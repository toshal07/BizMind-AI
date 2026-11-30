import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './db.ts';
import { callAIGateway, callStructuredWithRetry, isProviderConfigured } from './aiGateway.ts';
import { computeDeterministicAnalytics, detectAnomaliesAndRootCauses, runForecastingModels, validateDecisionBusinessRules } from './analyticsEngine.ts';
import { logAudit } from './auth.ts';

export const StrategyProposalSchema = z.object({
  title: z.string().min(5).max(160),
  category: z.string().min(2),
  problem: z.string().min(10),
  proposedAction: z.string().min(10),
  expectedImpact: z.string().min(4),
  estimatedCostUsd: z.number().min(0).max(5000000),
  expectedRoiPct: z.number().min(-100).max(1000),
  priority: z.enum(['High', 'Medium', 'Low']),
  riskLevel: z.enum(['High', 'Medium', 'Low']),
  confidence: z.number().min(0).max(1),
  assumptions: z.array(z.string()).min(1),
  limitations: z.string().min(5),
});

export const VerificationResultSchema = z.object({
  verified: z.boolean(),
  agreementScore: z.number().min(0).max(1),
  discrepancies: z.array(z.string()),
  unsupportedClaimsDetected: z.boolean(),
  requiresHumanReview: z.boolean(),
  summary: z.string().min(5),
});

export interface PipelineStageTrace {
  stageNumber: number;
  stageName: string;
  agentSlug: string;
  status: 'Completed' | 'Warning' | 'Blocked' | 'Pending Human Gate';
  durationMs: number;
  summary: string;
  evidence: Record<string, unknown>;
}

export async function executeMultiAgentWorkflow(params: {
  organizationId: string;
  workspaceId: string;
  workflowName: string;
  goal: string;
  actorEmail: string;
  actorRole: string;
  preferredModel?: string;
  preferredProvider?: string;
  verifierModel?: string;
  verifierProvider?: string;
  onProgress?: (stage: PipelineStageTrace) => void;
}) {
  const startedAt = Date.now();
  const traces: PipelineStageTrace[] = [];
  let totalTokens = 0;
  let totalCostUsd = 0;

  const emit = (trace: PipelineStageTrace) => {
    traces.push(trace);
    params.onProgress?.(trace);
  };

  // Stage 1: Supervisor & Input Preprocessing
  const t1 = Date.now();
  if (!params.goal || params.goal.trim().length < 6) {
    throw new Error('Incomplete input: Please provide a clear business goal (at least 6 characters).');
  }
  const analytics = computeDeterministicAnalytics(params.workspaceId);
  if (!analytics.hasData || !analytics.kpis) {
    throw new Error('Workspace has no active dataset. Upload a business dataset before running intelligence agents.');
  }

  emit({
    stageNumber: 1,
    stageName: 'Supervisor & Data Preprocessing',
    agentSlug: 'supervisor',
    status: 'Completed',
    durationMs: Date.now() - t1,
    summary: `Initialized ${analytics.datasets.length} dataset(s) (${analytics.kpis.totalOrders.toLocaleString()} orders, $${analytics.kpis.totalRevenue.toLocaleString()} revenue).`,
    evidence: { datasetsCount: analytics.datasets.length, isDemo: analytics.isDemo },
  });

  // Stage 2: Deterministic Financial, Sales, Customer, Forecasting & Anomaly Agents (Parallel compute)
  const t2 = Date.now();
  const anomResult = detectAnomaliesAndRootCauses(params.workspaceId);
  let forecastSummary: Record<string, unknown> = { status: 'Skipped (<6 periods)' };
  if (analytics.monthlySeries.length >= 6) {
    const fc = runForecastingModels(params.workspaceId, 'revenue', 3, 'Holt-Winters');
    forecastSummary = { algorithm: fc.algorithm, mapePct: fc.metrics.mapePct, next3Periods: fc.series.slice(-3) };
  }

  emit({
    stageNumber: 2,
    stageName: 'Financial, Sales, Forecasting & Anomaly Agents',
    agentSlug: 'financial_analyst',
    status: 'Completed',
    durationMs: Date.now() - t2,
    summary: `Computed deterministic KPIs (${analytics.kpis.profitMarginPct}% margin), detected ${anomResult.anomalies.length} anomaly event(s), and benchmarked revenue forecast.`,
    evidence: {
      revenue: analytics.kpis.totalRevenue,
      netProfit: analytics.kpis.netProfit,
      anomaliesCount: anomResult.anomalies.length,
      forecastSummary,
    },
  });

  // Stage 3: Strategy Agent (Model Selection + Prompt Engineering + Structured JSON + Schema Validation)
  const t3 = Date.now();
  const promptVersion = 'v2.0';
  const metricsContext = JSON.stringify({
    revenue: analytics.kpis.totalRevenue,
    expenses: analytics.kpis.totalExpenses,
    netProfit: analytics.kpis.netProfit,
    profitMarginPct: analytics.kpis.profitMarginPct,
    salesGrowthPct: analytics.kpis.salesGrowthPct,
    topAnomalies: anomResult.anomalies.slice(0, 3),
    topRootCause: anomResult.rootCauses[0] || null,
    forecastSummary,
  });

  const systemPrompt =
    `You are BizMind Strategy Agent (Prompt ${promptVersion}). Ground every claim strictly in the provided metrics JSON. Do not invent metrics. Return ONLY valid JSON matching: { "title": string, "category": string, "problem": string, "proposedAction": string, "expectedImpact": string, "estimatedCostUsd": number, "expectedRoiPct": number, "priority": "High"|"Medium"|"Low", "riskLevel": "High"|"Medium"|"Low", "confidence": number (0..1), "assumptions": string[], "limitations": string }.`;

  const strategyRes = await callStructuredWithRetry(
    {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      taskType: 'strategy',
      promptVersion,
      systemPrompt,
      userPrompt: `Business Goal: ${params.goal}\n\nVerified Workspace Metrics:\n${metricsContext}`,
      preferredModel: params.preferredModel,
      preferredProvider: params.preferredProvider,
    },
    StrategyProposalSchema,
    2
  );

  totalTokens += strategyRes.meta.inputTokens + strategyRes.meta.outputTokens;
  totalCostUsd += strategyRes.meta.estimatedCostUsd;

  emit({
    stageNumber: 3,
    stageName: 'Strategy Agent & Schema Validation',
    agentSlug: 'strategy',
    status: 'Completed',
    durationMs: Date.now() - t3,
    summary: `Generated schema-validated proposal "${strategyRes.data.title}" via ${strategyRes.meta.modelId} (${strategyRes.retryCount} retries).`,
    evidence: {
      modelId: strategyRes.meta.modelId,
      providerSlug: strategyRes.meta.providerSlug,
      routingReason: strategyRes.meta.routingReason,
      retryCount: strategyRes.retryCount,
      proposal: strategyRes.data,
    },
  });

  // Stage 4: Independent Multi-Model Verification Agent
  const t4 = Date.now();
  const secondModel = params.verifierModel || (strategyRes.meta.modelId === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen');
  const secondProvider = params.verifierProvider || (isProviderConfigured('groq') ? 'groq' : 'gemini');
  const verifierPrompt =
    `You are BizMind Independent Verification Agent (Prompt v1.4). Audit the primary proposal against ground-truth metrics. Check for hallucinations, exaggerated numbers, or missing assumptions. Return JSON: { "verified": boolean, "agreementScore": number (0..1), "discrepancies": string[], "unsupportedClaimsDetected": boolean, "requiresHumanReview": boolean, "summary": string }.`;

  const verifyRes = await callStructuredWithRetry(
    {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      taskType: 'verification',
      promptVersion: 'v1.4',
      systemPrompt: verifierPrompt,
      userPrompt: `Ground Truth Metrics:\n${metricsContext}\n\nPrimary Proposal:\n${JSON.stringify(strategyRes.data)}`,
      preferredModel: secondModel,
      preferredProvider: secondProvider === 'groq' && !isProviderConfigured('groq') ? 'gemini' : secondProvider,
    },
    VerificationResultSchema,
    1
  );

  totalTokens += verifyRes.meta.inputTokens + verifyRes.meta.outputTokens;
  totalCostUsd += verifyRes.meta.estimatedCostUsd;

  emit({
    stageNumber: 4,
    stageName: 'Independent Multi-Model Verification',
    agentSlug: 'verification',
    status: verifyRes.data.requiresHumanReview ? 'Warning' : 'Completed',
    durationMs: Date.now() - t4,
    summary: `Verified by ${verifyRes.meta.modelId}: Agreement ${(verifyRes.data.agreementScore * 100).toFixed(0)}%, Unsupported claims: ${verifyRes.data.unsupportedClaimsDetected ? 'Yes' : 'No'}.`,
    evidence: {
      verifierModel: verifyRes.meta.modelId,
      verifierProvider: verifyRes.meta.providerSlug,
      verification: verifyRes.data,
    },
  });

  // Stage 5: Deterministic Business Rules & Human Authorization Gate
  const t5 = Date.now();
  const ruleCheck = validateDecisionBusinessRules({
    workspaceId: params.workspaceId,
    userRole: params.actorRole,
    estimatedCostUsd: strategyRes.data.estimatedCostUsd,
    expectedRoiPct: strategyRes.data.expectedRoiPct,
  });

  emit({
    stageNumber: 5,
    stageName: 'Deterministic Business Rules & Decision Gate',
    agentSlug: 'decision',
    status: ruleCheck.passed ? 'Pending Human Gate' : 'Blocked',
    durationMs: Date.now() - t5,
    summary: ruleCheck.passed
      ? 'Passed deterministic business rules. Queued in Decision Approval Center for human confirmation.'
      : 'Blocked by deterministic business rules; recommendation saved as flagged.',
    evidence: ruleCheck,
  });

  // Stage 6: Persist Recommendation + Workflow Run + Audit Log
  const recId = `rec_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`
    INSERT INTO recommendations (
      id, organization_id, workspace_id, category, title, problem, evidence_json,
      proposed_action, expected_impact, estimated_cost_usd, priority, risk_level,
      confidence, assumptions_json, limitations, verification_status, approval_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    recId,
    params.organizationId,
    params.workspaceId,
    strategyRes.data.category,
    strategyRes.data.title,
    strategyRes.data.problem,
    JSON.stringify([`Revenue: $${analytics.kpis.totalRevenue.toLocaleString()}`, `Net Margin: ${analytics.kpis.profitMarginPct}%`]),
    strategyRes.data.proposedAction,
    strategyRes.data.expectedImpact,
    strategyRes.data.estimatedCostUsd,
    strategyRes.data.priority,
    strategyRes.data.riskLevel,
    strategyRes.data.confidence,
    JSON.stringify(strategyRes.data.assumptions),
    strategyRes.data.limitations,
    verifyRes.data.verified ? 'Verified' : 'Needs Review',
    ruleCheck.passed ? 'Pending' : 'Rule Blocked'
  );

  const runId = `wfr_${crypto.randomBytes(6).toString('hex')}`;
  const durationMs = Date.now() - startedAt;
  db.prepare(`
    INSERT INTO workflow_runs (
      id, organization_id, workspace_id, workflow_name, status, input_json,
      pipeline_trace_json, agent_outputs_json, verification_json, business_rule_result_json,
      total_cost_usd, total_tokens, duration_ms, started_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    runId,
    params.organizationId,
    params.workspaceId,
    params.workflowName,
    ruleCheck.passed ? 'Awaiting Human Approval' : 'Rule Blocked',
    JSON.stringify({ goal: params.goal }),
    JSON.stringify(traces),
    JSON.stringify({ recommendationId: recId, proposal: strategyRes.data }),
    JSON.stringify(verifyRes.data),
    JSON.stringify(ruleCheck),
    Number(totalCostUsd.toFixed(6)),
    totalTokens,
    durationMs,
    params.actorEmail
  );

  logAudit(params.organizationId, params.workspaceId, params.actorEmail, 'WORKFLOW_EXECUTED', 'workflow_run', runId, {
    recommendationId: recId,
    totalTokens,
    totalCostUsd,
    verified: verifyRes.data.verified,
    rulePassed: ruleCheck.passed,
  });

  return {
    runId,
    recommendationId: recId,
    status: ruleCheck.passed ? 'Awaiting Human Approval' : 'Rule Blocked',
    traces,
    proposal: strategyRes.data,
    verification: verifyRes.data,
    businessRuleResult: ruleCheck,
    totalTokens,
    totalCostUsd: Number(totalCostUsd.toFixed(6)),
    durationMs,
  };
}

export async function runSingleAgentPreview(params: {
  organizationId: string;
  workspaceId: string;
  agentSlug: string;
  prompt: string;
}) {
  const agent = db.prepare(`SELECT * FROM agents WHERE slug = ?`).get(params.agentSlug) as {
    name: string; description: string; default_model_id: string;
  } | undefined;
  if (!agent) throw new Error(`Agent "${params.agentSlug}" not found.`);

  const analytics = computeDeterministicAnalytics(params.workspaceId);
  const resp = await callAIGateway({
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    taskType: 'agent_orchestration',
    preferredModel: agent.default_model_id,
    systemPrompt: `You are ${agent.name} inside BizMind AI. Role: ${agent.description}. Only cite numbers from the provided workspace snapshot.`,
    userPrompt: `Workspace Snapshot: ${JSON.stringify(analytics.kpis || { note: 'No dataset uploaded yet' })}\n\nTask: ${params.prompt}`,
  });

  return { agent: agent.name, ...resp };
}
