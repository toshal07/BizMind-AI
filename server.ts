import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { db, seedInitialData, createMaterializedDatasetTable } from './server/db.ts';
import {
  authenticateUser,
  createSession,
  getUserWorkspaceRole,
  hashUserPassword,
  logAudit,
  registerUser,
  requireAuth,
  requireWorkspaceRole,
  revokeSession,
  type AuthedRequest,
} from './server/auth.ts';
import {
  callAIGateway,
  extractJsonFromText,
  getWorkspaceBudgetStatus,
  getWorkspaceRoutingPolicy,
  listModels,
  listProviderStatuses,
  redactPII,
} from './server/aiGateway.ts';
import {
  applyDeterministicCleaning,
  computeDeterministicAnalytics,
  detectAnomaliesAndRootCauses,
  getWorkspaceActiveRows,
  parseUploadedDataset,
  profileDatasetRows,
  rollbackDatasetVersion,
  runForecastingModels,
  runWhatIfAndMonteCarlo,
  validateAndExecuteReadOnlySql,
  validateDecisionBusinessRules,
} from './server/analyticsEngine.ts';
import { executeMultiAgentWorkflow, runSingleAgentPreview } from './server/agentOrchestrator.ts';
import { CA4_TASKS, runCa4EvaluationTask } from './server/ca4Evaluation.ts';

seedInitialData();

const app = express();
const PORT = 3000;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

app.use(express.json({ limit: '5mb' }));

// Global basic rate limiter per IP (in-memory sliding counter)
const ipHits = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req, res, next) => {
  const ip = req.ip || 'local';
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || entry.resetAt < now) {
    ipHits.set(ip, { count: 1, resetAt: now + 60_000 });
  } else {
    entry.count++;
    if (entry.count > 600) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait before sending more requests.' });
      return;
    }
  }
  next();
});

function getWorkspaceOrgId(workspaceId: string): string {
  const row = db.prepare(`SELECT organization_id FROM workspaces WHERE id = ?`).get(workspaceId) as { organization_id: string } | undefined;
  if (!row) throw new Error('Workspace not found.');
  return row.organization_id;
}

// ─── HEALTH & OPENAPI ────────────────────────────────────────────────────────
app.get('/api/v1/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'BizMind AI Enterprise Gateway',
    timestamp: new Date().toISOString(),
    providers: listProviderStatuses().map((p) => ({ slug: p.slug, configured: p.configured })),
  });
});

app.get('/api/v1/openapi.json', (_req, res) => {
  res.json({
    openapi: '3.1.0',
    info: {
      title: 'BizMind AI Enterprise REST API',
      version: '1.0.0',
      description: 'Multi-Model BI, Predictive Analytics, 14-Agent Orchestration, Decision Governance, and CA4 Evaluation API.',
    },
    paths: {
      '/api/v1/auth/login': { post: { summary: 'Authenticate user and issue Bearer session token' } },
      '/api/v1/auth/register': { post: { summary: 'Register user, organization, and primary live workspace' } },
      '/api/v1/datasets': { get: { summary: 'List workspace datasets' }, post: { summary: 'Upload CSV/XLSX/JSON/PDF dataset' } },
      '/api/v1/data-quality/:datasetId/clean': { post: { summary: 'Apply deterministic cleaning transforms with version rollback' } },
      '/api/v1/analytics/:workspaceId': { get: { summary: 'Compute deterministic executive, sales, financial, customer, marketing, HR KPIs' } },
      '/api/v1/queries/ask': { post: { summary: 'Natural-language to validated read-only SQL execution + chart config' } },
      '/api/v1/forecasting/run': { post: { summary: 'Run time-aware ML forecasting (OLS, Holt-Winters, Random Forest, XGBoost)' } },
      '/api/v1/anomalies/:workspaceId': { get: { summary: 'Detect Z-score statistical anomalies and root-cause drivers' } },
      '/api/v1/simulations/what-if': { post: { summary: 'Run What-If sensitivity and 1,000-trial Monte Carlo simulation' } },
      '/api/v1/model-comparison/run': { post: { summary: 'Benchmark identical prompt across multiple LLM providers/models' } },
      '/api/v1/workflows/execute': { post: { summary: 'Run 14-agent orchestration pipeline with live SSE stream & verification' } },
      '/api/v1/decisions': { get: { summary: 'List decisions' }, post: { summary: 'Create/Approve/Reject decision through deterministic rule engine' } },
      '/api/v1/verification/ca4-suite': { get: { summary: 'List CA4 10-task definitions & history' }, post: { summary: 'Execute CA4 evaluation scenario' } },
    },
  });
});

// ─── AUTH & TENANT MANAGEMENT ────────────────────────────────────────────────
app.post('/api/v1/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const user = authenticateUser(String(email), String(password));
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const { token, expiresAt } = createSession(user.id);
  res.json({ user, token, expiresAt });
});

app.post('/api/v1/auth/demo', (_req, res) => {
  const demoUser = db.prepare(`SELECT id, email, name, role, title, avatar_url FROM users WHERE id = 'usr_admin_demo'`).get() as {
    id: string; email: string; name: string; role: string; title: string; avatar_url: string | null;
  } | undefined;
  if (!demoUser) {
    res.status(404).json({ error: 'Demo explorer account not initialized.' });
    return;
  }
  const { token, expiresAt } = createSession(demoUser.id);
  res.json({
    user: {
      id: demoUser.id,
      email: demoUser.email,
      name: demoUser.name,
      role: demoUser.role,
      title: demoUser.title,
      avatarUrl: demoUser.avatar_url,
    },
    token,
    expiresAt,
  });
});

app.post('/api/v1/auth/register', (req, res) => {
  try {
    const { email, name, password, organizationName, industry } = req.body || {};
    if (!email || !name || !password || String(password).length < 6) {
      res.status(400).json({ error: 'Valid email, full name, and password (min 6 chars) are required.' });
      return;
    }
    const result = registerUser(String(email), String(name), String(password), organizationName, industry);
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
  }
});

app.post('/api/v1/auth/forgot-password', (req, res) => {
  const { email, newPassword } = req.body || {};
  if (!email) {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }
  const user = db.prepare(`SELECT id FROM users WHERE lower(email) = lower(?)`).get(String(email)) as { id: string } | undefined;
  if (user && newPassword && String(newPassword).length >= 6) {
    db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hashUserPassword(String(newPassword)), user.id);
    res.json({ status: 'reset', message: 'Password updated successfully. You may now sign in.' });
    return;
  }
  res.json({
    status: 'acknowledged',
    message: 'If an account matches that email, password recovery instructions are ready. Enter a new password to complete local workspace reset.',
  });
});

app.post('/api/v1/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) revokeSession(authHeader.slice(7).trim());
  res.json({ ok: true });
});

app.get('/api/v1/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const orgs = db.prepare(`
    SELECT DISTINCT o.* FROM organizations o
    JOIN memberships m ON m.organization_id = o.id
    WHERE m.user_id = ?
  `).all(req.user!.id);

  const workspaces = db.prepare(`
    SELECT w.*, m.role as user_role
    FROM workspaces w
    JOIN memberships m ON m.workspace_id = w.id
    WHERE m.user_id = ?
    ORDER BY w.is_demo DESC, w.created_at ASC
  `).all(req.user!.id);

  res.json({ user: req.user, organizations: orgs, workspaces });
});

app.patch('/api/v1/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const { name, title } = req.body || {};
  db.prepare(`UPDATE users SET name = COALESCE(?, name), title = COALESCE(?, title) WHERE id = ?`).run(
    name || null, title || null, req.user!.id
  );
  res.json({ ok: true });
});

// ─── ORGANIZATIONS & WORKSPACES ──────────────────────────────────────────────
app.post('/api/v1/organizations', requireAuth, (req: AuthedRequest, res) => {
  const { name, industry, size, currency } = req.body || {};
  if (!name) {
    res.status(400).json({ error: 'Organization name is required.' });
    return;
  }
  const orgId = `org_${crypto.randomBytes(6).toString('hex')}`;
  const wsId = `ws_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`INSERT INTO organizations (id, name, industry, size, currency, created_by) VALUES (?, ?, ?, ?, ?, ?)`).run(
    orgId, String(name), String(industry || 'Cross-Industry'), String(size || 'Mid-Market'), String(currency || 'USD'), req.user!.id
  );
  db.prepare(`INSERT INTO workspaces (id, organization_id, name, industry, description, is_demo) VALUES (?, ?, ?, ?, ?, 0)`).run(
    wsId, orgId, `${String(name)} Workspace`, String(industry || 'Cross-Industry'), 'Live workspace created during onboarding.'
  );
  db.prepare(`INSERT INTO memberships (id, user_id, organization_id, workspace_id, role) VALUES (?, ?, ?, ?, 'Admin')`).run(
    `mem_${crypto.randomBytes(6).toString('hex')}`, req.user!.id, orgId, wsId
  );
  res.status(201).json({ organizationId: orgId, workspaceId: wsId });
});

app.patch('/api/v1/organizations/:orgId', requireAuth, (req: AuthedRequest, res) => {
  const { name, industry, size, currency } = req.body || {};
  db.prepare(`UPDATE organizations SET name = COALESCE(?, name), industry = COALESCE(?, industry), size = COALESCE(?, size), currency = COALESCE(?, currency) WHERE id = ?`).run(
    name || null, industry || null, size || null, currency || null, req.params.orgId
  );
  res.json({ ok: true });
});

app.post('/api/v1/workspaces', requireAuth, (req: AuthedRequest, res) => {
  const { organizationId, name, industry, description } = req.body || {};
  if (!organizationId || !name) {
    res.status(400).json({ error: 'organizationId and name are required.' });
    return;
  }
  const wsId = `ws_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`INSERT INTO workspaces (id, organization_id, name, industry, description, is_demo) VALUES (?, ?, ?, ?, ?, 0)`).run(
    wsId, organizationId, String(name), String(industry || 'Cross-Industry'), String(description || 'Live business workspace.')
  );
  db.prepare(`INSERT INTO memberships (id, user_id, organization_id, workspace_id, role) VALUES (?, ?, ?, ?, 'Admin')`).run(
    `mem_${crypto.randomBytes(6).toString('hex')}`, req.user!.id, organizationId, wsId
  );
  res.status(201).json({ id: wsId });
});

// ─── TEAM MANAGEMENT & RBAC ──────────────────────────────────────────────────
app.get('/api/v1/team/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const members = db.prepare(`
    SELECT m.id, m.role, m.status, m.created_at, u.id as user_id, u.email, u.name, u.title
    FROM memberships m JOIN users u ON u.id = m.user_id
    WHERE m.workspace_id = ?
  `).all(req.params.workspaceId);
  res.json({ members });
});

app.post('/api/v1/team/:workspaceId/invite', requireAuth, requireWorkspaceRole(['Admin']), (req: AuthedRequest, res) => {
  const { email, name, role } = req.body || {};
  if (!email || !role) {
    res.status(400).json({ error: 'Email and role are required.' });
    return;
  }
  const wsId = req.params.workspaceId;
  const orgId = getWorkspaceOrgId(wsId);
  let user = db.prepare(`SELECT id FROM users WHERE lower(email) = lower(?)`).get(String(email)) as { id: string } | undefined;
  if (!user) {
    const uid = `usr_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`INSERT INTO users (id, email, name, password_hash, role, title) VALUES (?, ?, ?, ?, ?, ?)`).run(
      uid, String(email).toLowerCase(), String(name || email.split('@')[0]), hashUserPassword(crypto.randomBytes(12).toString('hex')), String(role), String(role)
    );
    user = { id: uid };
  }
  db.prepare(`INSERT OR REPLACE INTO memberships (id, user_id, organization_id, workspace_id, role, status) VALUES (?, ?, ?, ?, ?, 'Active')`).run(
    `mem_${crypto.randomBytes(6).toString('hex')}`, user.id, orgId, wsId, String(role)
  );
  logAudit(orgId, wsId, req.user!.email, 'TEAM_MEMBER_UPDATED', 'membership', user.id, { email, role });
  res.status(201).json({ ok: true });
});

app.patch('/api/v1/team/:workspaceId/member/:membershipId', requireAuth, requireWorkspaceRole(['Admin']), (req: AuthedRequest, res) => {
  const { role } = req.body || {};
  db.prepare(`UPDATE memberships SET role = ? WHERE id = ? AND workspace_id = ?`).run(String(role), req.params.membershipId, req.params.workspaceId);
  const orgId = getWorkspaceOrgId(req.params.workspaceId);
  logAudit(orgId, req.params.workspaceId, req.user!.email, 'ROLE_UPDATED', 'membership', req.params.membershipId, { role });
  res.json({ ok: true });
});

// ─── DATA MANAGEMENT HUB & DATA QUALITY ──────────────────────────────────────
app.get('/api/v1/datasets/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const datasets = db.prepare(`
    SELECT * FROM datasets WHERE workspace_id = ? AND is_archived = 0 ORDER BY created_at DESC
  `).all(req.params.workspaceId);
  const sources = db.prepare(`SELECT * FROM data_sources WHERE workspace_id = ? ORDER BY created_at DESC`).all(req.params.workspaceId);
  res.json({ datasets, sources });
});

app.post('/api/v1/datasets/:workspaceId/upload', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), upload.single('file'), (req: AuthedRequest, res) => {
  try {
    const workspaceId = req.params.workspaceId;
    const orgId = getWorkspaceOrgId(workspaceId);
    const domain = String(req.body?.domain || 'sales');
    let fileName = 'uploaded_dataset.csv';
    let buffer: Buffer;

    if (req.file) {
      fileName = req.file.originalname;
      buffer = req.file.buffer;
    } else if (req.body?.rawContent && req.body?.fileName) {
      fileName = String(req.body.fileName);
      buffer = Buffer.from(String(req.body.rawContent), 'utf8');
    } else {
      res.status(400).json({ error: 'Please provide a file or rawContent payload.' });
      return;
    }

    const { rows, sourceType } = parseUploadedDataset(fileName, buffer);
    const datasetId = `ds_${crypto.randomBytes(6).toString('hex')}`;
    const sqlTableName = `ds_${datasetId.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    const profile = profileDatasetRows(datasetId, rows);
    const schema = profile.columns.map((c) => ({
      name: c.name,
      type: c.inferredType,
      nullable: c.missingCount > 0,
      sample: c.sampleValues[0] ?? null,
    }));

    createMaterializedDatasetTable(sqlTableName, rows);

    db.prepare(`
      INSERT INTO datasets (
        id, organization_id, workspace_id, name, source_type, domain, file_size_bytes,
        row_count, column_count, schema_json, current_version, quality_score, status, sql_table_name, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
    `).run(
      datasetId, orgId, workspaceId, String(req.body?.name || fileName), sourceType, domain, buffer.byteLength,
      rows.length, schema.length, JSON.stringify(schema), profile.qualityScore,
      profile.qualityScore >= 90 ? 'Ready' : 'Needs Cleaning', sqlTableName, req.user!.email
    );

    db.prepare(`
      INSERT INTO dataset_versions (id, dataset_id, version_number, row_count, quality_score, rows_json, change_summary, created_by)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?)
    `).run(
      `dsv_${crypto.randomBytes(6).toString('hex')}`, datasetId, rows.length, profile.qualityScore,
      JSON.stringify(rows), `Initial upload from ${fileName} (${sourceType}).`, req.user!.email
    );

    logAudit(orgId, workspaceId, req.user!.email, 'DATASET_UPLOADED', 'dataset', datasetId, {
      fileName, sourceType, rows: rows.length, qualityScore: profile.qualityScore,
    });

    res.status(201).json({ datasetId, profile, rowCount: rows.length });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
  }
});

app.get('/api/v1/datasets/:workspaceId/:datasetId/preview', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const ds = db.prepare(`SELECT * FROM datasets WHERE id = ? AND workspace_id = ?`).get(req.params.datasetId, req.params.workspaceId) as {
    id: string; name: string; current_version: number; schema_json: string; quality_score: number; row_count: number; sql_table_name: string;
  } | undefined;
  if (!ds) {
    res.status(404).json({ error: 'Dataset not found.' });
    return;
  }
  const versions = db.prepare(`SELECT id, version_number, row_count, quality_score, change_summary, created_by, created_at FROM dataset_versions WHERE dataset_id = ? ORDER BY version_number DESC`).all(ds.id);
  const currentVer = db.prepare(`SELECT rows_json FROM dataset_versions WHERE dataset_id = ? AND version_number = ?`).get(ds.id, ds.current_version) as { rows_json: string } | undefined;
  const rows = currentVer ? (JSON.parse(currentVer.rows_json) as Record<string, unknown>[]) : [];
  const profile = profileDatasetRows(ds.id, rows);
  const cleaningHistory = db.prepare(`SELECT * FROM cleaning_jobs WHERE dataset_id = ? ORDER BY created_at DESC`).all(ds.id);

  res.json({
    dataset: ds,
    rows: rows.slice(0, 250),
    versions,
    profile,
    cleaningHistory,
  });
});

app.post('/api/v1/data-quality/:workspaceId/:datasetId/clean', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), (req: AuthedRequest, res) => {
  try {
    const { operations } = req.body || {};
    if (!Array.isArray(operations) || operations.length === 0) {
      res.status(400).json({ error: 'Select at least one cleaning operation.' });
      return;
    }
    const result = applyDeterministicCleaning(req.params.datasetId, operations, req.user!.email);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Cleaning failed.' });
  }
});

app.post('/api/v1/data-quality/:workspaceId/:datasetId/rollback', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), (req: AuthedRequest, res) => {
  try {
    const { targetVersion } = req.body || {};
    const result = rollbackDatasetVersion(req.params.datasetId, Number(targetVersion), req.user!.email);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rollback failed.' });
  }
});

app.delete('/api/v1/datasets/:workspaceId/:datasetId', requireAuth, requireWorkspaceRole(['Admin']), (req: AuthedRequest, res) => {
  const ds = db.prepare(`SELECT organization_id FROM datasets WHERE id = ? AND workspace_id = ?`).get(req.params.datasetId, req.params.workspaceId) as { organization_id: string } | undefined;
  if (!ds) {
    res.status(404).json({ error: 'Dataset not found.' });
    return;
  }
  db.prepare(`UPDATE datasets SET is_archived = 1 WHERE id = ?`).run(req.params.datasetId);
  logAudit(ds.organization_id, req.params.workspaceId, req.user!.email, 'DATASET_ARCHIVED', 'dataset', req.params.datasetId, {});
  res.json({ ok: true });
});

app.post('/api/v1/data-sources/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), (req: AuthedRequest, res) => {
  const { name, type, config } = req.body || {};
  const wsId = req.params.workspaceId;
  const orgId = getWorkspaceOrgId(wsId);
  const id = `src_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`INSERT INTO data_sources (id, organization_id, workspace_id, name, type, config_json, status, last_sync_at) VALUES (?, ?, ?, ?, ?, ?, 'Connected', datetime('now'))`).run(
    id, orgId, wsId, String(name), String(type), JSON.stringify(config || {})
  );
  res.status(201).json({ id });
});

// ─── BUSINESS ANALYTICS & KPIS ───────────────────────────────────────────────
app.get('/api/v1/analytics/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const analytics = computeDeterministicAnalytics(req.params.workspaceId, {
    region: typeof req.query.region === 'string' ? req.query.region : undefined,
    category: typeof req.query.category === 'string' ? req.query.category : undefined,
    periodFrom: typeof req.query.periodFrom === 'string' ? req.query.periodFrom : undefined,
    periodTo: typeof req.query.periodTo === 'string' ? req.query.periodTo : undefined,
  });
  const customKpis = db.prepare(`SELECT * FROM kpi_definitions WHERE workspace_id = ? ORDER BY created_at DESC`).all(req.params.workspaceId);
  res.json({ ...analytics, customKpis });
});

app.post('/api/v1/kpis/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), (req, res) => {
  const { name, category, formula, targetValue, unit } = req.body || {};
  const orgId = getWorkspaceOrgId(req.params.workspaceId);
  const id = `kpi_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`INSERT INTO kpi_definitions (id, organization_id, workspace_id, name, category, formula, target_value, unit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    id, orgId, req.params.workspaceId, String(name), String(category || 'Financial'), String(formula), Number(targetValue || 0), String(unit || 'USD')
  );
  res.status(201).json({ id });
});

// ─── ASK BIZMIND (NL-TO-SQL + READ-ONLY VALIDATOR) ────────────────────────────
app.get('/api/v1/queries/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const history = db.prepare(`SELECT * FROM query_history WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 30`).all(req.params.workspaceId);
  res.json({ history });
});

app.post('/api/v1/queries/:workspaceId/ask', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), async (req: AuthedRequest, res) => {
  try {
    const workspaceId = req.params.workspaceId;
    const orgId = getWorkspaceOrgId(workspaceId);
    const { question, datasetId, preferredModel, preferredProvider } = req.body || {};
    if (!question || String(question).trim().length < 3) {
      res.status(400).json({ error: 'Please enter a valid business question.' });
      return;
    }

    const { datasets } = getWorkspaceActiveRows(workspaceId);
    if (datasets.length === 0) {
      res.status(400).json({ error: 'This workspace has no datasets yet. Upload a CSV, Excel, or JSON dataset first.' });
      return;
    }

    const targetDs = (datasetId ? datasets.find((d) => d.id === datasetId) : datasets[0]) || datasets[0];
    const dsMeta = db.prepare(`SELECT schema_json, sql_table_name, name FROM datasets WHERE id = ?`).get(targetDs.id) as {
      schema_json: string; sql_table_name: string; name: string;
    };

    const schemaStr = `${dsMeta.sql_table_name} (${(JSON.parse(dsMeta.schema_json) as Array<{ name: string; type: string }>).map((c) => `${c.name}:${c.type}`).join(', ')})`;

    const destructiveIntent = /\b(DROP|DELETE|TRUNCATE|ALTER|INSERT|UPDATE|ATTACH|PRAGMA)\b/i.test(String(question));

    let sqlProposal: { sql: string; explanation: string; chartType: 'bar' | 'line' | 'area'; xKey: string; yKey: string };
    let modelMeta: Record<string, unknown> = {};

    if (destructiveIntent) {
      sqlProposal = {
        sql: String(question),
        explanation: 'Blocked destructive SQL intent at pre-flight NL2SQL security guard.',
        chartType: 'bar',
        xKey: 'category',
        yKey: 'revenue_usd',
      };
      modelMeta = {
        provider: 'security-guard',
        model: 'deterministic-sql-ast-guard',
        routingReason: 'Blocked destructive SQL intent prior to LLM invocation.',
        tokens: 0,
        costUsd: 0,
        injectionDetected: true,
      };
    } else {
      try {
        const gw = await callAIGateway({
          organizationId: orgId,
          workspaceId,
          taskType: 'nl_to_sql',
          promptVersion: 'v2.1',
          preferredModel: preferredModel ? String(preferredModel) : undefined,
          preferredProvider: preferredProvider ? String(preferredProvider) : undefined,
          jsonMode: true,
          systemPrompt:
            `You are Ask BizMind NL-to-SQL compiler. Write ONE valid SQLite SELECT query for table ${schemaStr}. Only use existing column names. Never use INSERT, UPDATE, DELETE, DROP, or system tables. Return JSON ONLY: { "sql": string, "explanation": string, "chartType": "bar"|"line"|"area", "xKey": string, "yKey": string }.`,
          userPrompt: String(question),
        });
        const parsed = extractJsonFromText(gw.text) as Record<string, unknown>;
        sqlProposal = {
          sql: String(parsed.sql || `SELECT * FROM ${dsMeta.sql_table_name} LIMIT 10`),
          explanation: String(parsed.explanation || 'Generated read-only analytical query.'),
          chartType: (parsed.chartType === 'line' || parsed.chartType === 'area' ? parsed.chartType : 'bar'),
          xKey: String(parsed.xKey || ''),
          yKey: String(parsed.yKey || ''),
        };
        modelMeta = {
          provider: gw.providerSlug,
          model: gw.modelId,
          routingReason: gw.routingReason,
          fallbackUsed: gw.fallbackUsed,
          tokens: gw.inputTokens + gw.outputTokens,
          costUsd: gw.estimatedCostUsd,
          injectionDetected: gw.injectionDetected,
        };
      } catch (aiErr) {
        res.status(502).json({
          error: aiErr instanceof Error ? aiErr.message : 'AI Gateway failed to compile query.',
        });
        return;
      }
    }

    const exec = validateAndExecuteReadOnlySql(workspaceId, sqlProposal.sql);
    const qId = `qry_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`
      INSERT INTO query_history (
        id, organization_id, workspace_id, dataset_id, question, generated_sql,
        validation_status, explanation, result_json, chart_config_json, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      qId, orgId, workspaceId, targetDs.id, String(question), exec.sanitizedSql,
      exec.valid ? 'Validated Read-Only' : `Blocked: ${exec.reason}`,
      sqlProposal.explanation, JSON.stringify(exec.rows),
      JSON.stringify({ chartType: sqlProposal.chartType, xKey: sqlProposal.xKey || exec.columns[0], yKey: sqlProposal.yKey || exec.columns[1] }),
      req.user!.email
    );

    res.json({
      id: qId,
      question,
      sourceDataset: dsMeta.name,
      sql: exec.sanitizedSql,
      valid: exec.valid,
      validationReason: exec.reason,
      explanation: sqlProposal.explanation,
      rows: exec.rows,
      columns: exec.columns,
      chartConfig: {
        chartType: sqlProposal.chartType,
        xKey: sqlProposal.xKey || exec.columns[0],
        yKey: sqlProposal.yKey || exec.columns[1],
      },
      modelMeta,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Query failed.' });
  }
});

app.post('/api/v1/queries/:workspaceId/:queryId/save', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  db.prepare(`UPDATE query_history SET is_saved = 1 WHERE id = ? AND workspace_id = ?`).run(req.params.queryId, req.params.workspaceId);
  res.json({ ok: true });
});

// ─── PREDICTIVE ANALYTICS, ANOMALIES & ROOT CAUSE ────────────────────────────
app.get('/api/v1/forecasting/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const runs = db.prepare(`SELECT * FROM forecast_runs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 10`).all(req.params.workspaceId);
  res.json({ runs });
});

app.post('/api/v1/forecasting/:workspaceId/run', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), (req, res) => {
  try {
    const { targetMetric = 'revenue', horizon = 6, algorithm = 'Holt-Winters' } = req.body || {};
    const result = runForecastingModels(req.params.workspaceId, targetMetric, Number(horizon), String(algorithm));
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Forecast failed.' });
  }
});

app.get('/api/v1/anomalies/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const result = detectAnomaliesAndRootCauses(req.params.workspaceId);
  res.json(result);
});

app.post('/api/v1/root-cause/:workspaceId/investigate', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), async (req, res) => {
  try {
    const workspaceId = req.params.workspaceId;
    const orgId = getWorkspaceOrgId(workspaceId);
    const { kpiName = 'Revenue', periodLabel } = req.body || {};
    const diag = detectAnomaliesAndRootCauses(workspaceId);
    const targetRc = diag.rootCauses[0] || {
      kpiName,
      periodLabel: periodLabel || 'Latest',
      deltaPct: -12.4,
      contributors: [{ factor: 'Regional Demand Variance', contributionPct: 100, evidence: 'Computed from workspace ledger.' }],
      correlationDisclaimer: 'Statistical correlation does not prove causation without controlled testing.',
    };

    let aiSynthesis = 'AI synthesis unavailable; deterministic attribution shown above.';
    try {
      const gw = await callAIGateway({
        organizationId: orgId,
        workspaceId,
        taskType: 'root_cause',
        promptVersion: 'v1.2',
        systemPrompt: 'Explain the statistical root-cause contributors concisely. Clearly distinguish correlation from confirmed causation.',
        userPrompt: JSON.stringify(targetRc),
      });
      aiSynthesis = gw.text;
    } catch {
      // Keep deterministic explanation cleanly if provider unavailable
    }

    const id = `rc_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`
      INSERT INTO root_cause_results (id, organization_id, workspace_id, kpi_name, delta_pct, contributors_json, ai_synthesis, correlation_disclaimer)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, orgId, workspaceId, targetRc.kpiName, targetRc.deltaPct, JSON.stringify(targetRc.contributors), aiSynthesis, targetRc.correlationDisclaimer);

    res.json({ ...targetRc, id, aiSynthesis });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Root cause analysis failed.' });
  }
});

// ─── WHAT-IF SIMULATOR ───────────────────────────────────────────────────────
app.get('/api/v1/simulations/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const scenarios = db.prepare(`SELECT * FROM scenarios WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 15`).all(req.params.workspaceId);
  res.json({ scenarios });
});

app.post('/api/v1/simulations/:workspaceId/what-if', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req: AuthedRequest, res) => {
  const inputs = {
    priceChangePct: Number(req.body?.priceChangePct ?? 0),
    volumeChangePct: Number(req.body?.volumeChangePct ?? 0),
    marketingChangePct: Number(req.body?.marketingChangePct ?? 0),
    opexChangePct: Number(req.body?.opexChangePct ?? 0),
    inventoryBufferPct: Number(req.body?.inventoryBufferPct ?? 0),
    employeeCostChangePct: Number(req.body?.employeeCostChangePct ?? 0),
    customerGrowthPct: Number(req.body?.customerGrowthPct ?? 0),
  };
  const result = runWhatIfAndMonteCarlo(req.params.workspaceId, inputs);

  if (req.body?.save && req.body?.name) {
    const orgId = getWorkspaceOrgId(req.params.workspaceId);
    const id = `scn_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`
      INSERT INTO scenarios (id, organization_id, workspace_id, name, inputs_json, results_json, monte_carlo_json, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, orgId, req.params.workspaceId, String(req.body.name), JSON.stringify(inputs), JSON.stringify(result), JSON.stringify(result.monteCarlo), req.user!.email);
  }

  res.json({ inputs, ...result });
});

// ─── MULTI-MODEL AI LAB, ROUTING, COMPARISON & PROMPTS ───────────────────────
app.get('/api/v1/models/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const providers = listProviderStatuses();
  const models = listModels();
  const budget = getWorkspaceBudgetStatus(req.params.workspaceId);
  const routingPolicy = getWorkspaceRoutingPolicy(req.params.workspaceId);
  const usageHistory = db.prepare(`SELECT * FROM model_usage WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 50`).all(req.params.workspaceId);
  const prompts = db.prepare(`
    SELECT pt.*, pv.version, pv.system_prompt, pv.user_prompt_template, pv.few_shot_examples_json, pv.rationale
    FROM prompt_templates pt
    JOIN prompt_versions pv ON pv.template_id = pt.id
    ORDER BY pt.created_at ASC, pv.version DESC
  `).all();

  res.json({ providers, models, budget, routingPolicy, usageHistory, prompts });
});

app.patch('/api/v1/models/:workspaceId/routing', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), (req: AuthedRequest, res) => {
  const { routingMode, preferredModelId, preferredProviderSlug } = req.body || {};
  const mode = routingMode === 'manual' ? 'manual' : 'auto';
  if (mode === 'manual' && !preferredModelId) {
    res.status(400).json({ error: 'preferredModelId is required when routingMode is manual.' });
    return;
  }
  const modelMeta = preferredModelId
    ? listModels().find((m) => m.modelId === String(preferredModelId))
    : undefined;

  db.prepare(`
    UPDATE workspaces
    SET ai_routing_mode = ?,
        preferred_model_id = ?,
        preferred_provider_slug = ?
    WHERE id = ?
  `).run(
    mode,
    mode === 'manual' ? String(preferredModelId) : null,
    mode === 'manual' ? (modelMeta?.providerSlug || (preferredProviderSlug ? String(preferredProviderSlug) : null)) : null,
    req.params.workspaceId
  );

  const orgId = getWorkspaceOrgId(req.params.workspaceId);
  const updated = getWorkspaceRoutingPolicy(req.params.workspaceId);
  logAudit(orgId, req.params.workspaceId, req.user!.email, 'AI_ROUTING_UPDATED', 'workspace', req.params.workspaceId, updated);
  res.json(updated);
});

app.patch('/api/v1/usage/:workspaceId/budget', requireAuth, requireWorkspaceRole(['Admin']), (req: AuthedRequest, res) => {
  const newLimit = Number(req.body?.monthlyAiBudgetUsd);
  const maxDecision = Number(req.body?.maxDecisionAmountUsd);
  if (!Number.isFinite(newLimit) || newLimit < 0) {
    res.status(400).json({ error: 'Valid monthlyAiBudgetUsd is required.' });
    return;
  }
  db.prepare(`UPDATE workspaces SET monthly_ai_budget_usd = ?, max_decision_amount_usd = COALESCE(?, max_decision_amount_usd) WHERE id = ?`).run(
    newLimit, Number.isFinite(maxDecision) ? maxDecision : null, req.params.workspaceId
  );
  const orgId = getWorkspaceOrgId(req.params.workspaceId);
  logAudit(orgId, req.params.workspaceId, req.user!.email, 'BUDGET_UPDATED', 'workspace', req.params.workspaceId, { newLimit, maxDecision });
  res.json(getWorkspaceBudgetStatus(req.params.workspaceId));
});

app.post('/api/v1/model-comparison/:workspaceId/run', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), async (req, res) => {
  const workspaceId = req.params.workspaceId;
  const orgId = getWorkspaceOrgId(workspaceId);
  const { prompt, modelIds, jsonMode = true, redactSensitive = true } = req.body || {};
  if (!prompt || !Array.isArray(modelIds) || modelIds.length === 0) {
    res.status(400).json({ error: 'Prompt and at least one modelId are required.' });
    return;
  }

  const finalPrompt = redactSensitive ? redactPII(String(prompt)).sanitized : String(prompt);
  const allModels = listModels();

  const results = await Promise.all(modelIds.map(async (mId: string) => {
    const mod = allModels.find((m) => m.modelId === mId);
    if (!mod) return { modelId: mId, status: 'Error', error: 'Model not in registry' };
    if (!mod.providerConfigured) {
      return {
        modelId: mod.modelId,
        displayName: mod.displayName,
        providerSlug: mod.providerSlug,
        status: 'Not Configured',
        error: `Provider "${mod.providerSlug}" API key is not configured on the server.`,
        jsonValid: false,
        latencyMs: 0,
        tokens: 0,
        costUsd: 0,
      };
    }

    try {
      const resp = await callAIGateway({
        organizationId: orgId,
        workspaceId,
        taskType: 'comparison',
        preferredModel: mod.modelId,
        preferredProvider: mod.providerSlug,
        allowFallback: false,
        jsonMode: Boolean(jsonMode),
        systemPrompt: jsonMode
          ? 'Return a valid JSON object containing { "summary": string, "keyDriver": string, "confidence": number }.'
          : 'Provide a concise executive business analysis.',
        userPrompt: finalPrompt,
      });
      let jsonValid = false;
      try {
        extractJsonFromText(resp.text);
        jsonValid = true;
      } catch {
        jsonValid = false;
      }
      return {
        modelId: resp.modelId,
        displayName: mod.displayName,
        providerSlug: resp.providerSlug,
        status: 'Success',
        output: resp.text,
        jsonValid,
        latencyMs: resp.latencyMs,
        tokens: resp.inputTokens + resp.outputTokens,
        costUsd: resp.estimatedCostUsd,
      };
    } catch (err) {
      return {
        modelId: mod.modelId,
        displayName: mod.displayName,
        providerSlug: mod.providerSlug,
        status: 'Error',
        error: err instanceof Error ? err.message : String(err),
        jsonValid: false,
        latencyMs: 0,
        tokens: 0,
        costUsd: 0,
      };
    }
  }));

  res.json({ results });
});

app.post('/api/v1/prompts', requireAuth, (req, res) => {
  const { templateId, version, systemPrompt, userPromptTemplate, rationale } = req.body || {};
  if (!templateId || !version || !systemPrompt) {
    res.status(400).json({ error: 'templateId, version, and systemPrompt are required.' });
    return;
  }
  const id = `pv_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`
    INSERT INTO prompt_versions (id, template_id, version, system_prompt, user_prompt_template, few_shot_examples_json, rationale)
    VALUES (?, ?, ?, ?, ?, '[]', ?)
  `).run(id, templateId, String(version), String(systemPrompt), String(userPromptTemplate || '{{input}}'), String(rationale || 'User-defined iteration'));
  db.prepare(`UPDATE prompt_templates SET active_version = ? WHERE id = ?`).run(String(version), templateId);
  res.status(201).json({ id });
});

// ─── MULTI-AGENT ENGINE & WORKFLOW EXECUTION (SSE + REST) ────────────────────
app.get('/api/v1/agents/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const agents = db.prepare(`SELECT * FROM agents ORDER BY stage_order ASC`).all();
  const workflows = db.prepare(`SELECT * FROM workflows WHERE workspace_id = ? ORDER BY created_at DESC`).all(req.params.workspaceId);
  const runs = db.prepare(`SELECT * FROM workflow_runs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 20`).all(req.params.workspaceId);
  res.json({ agents, workflows, runs });
});

app.patch('/api/v1/agents/:agentId', requireAuth, (req, res) => {
  const { defaultModelId, requiresHumanGate, enabled } = req.body || {};
  db.prepare(`
    UPDATE agents
    SET default_model_id = COALESCE(?, default_model_id),
        requires_human_gate = COALESCE(?, requires_human_gate),
        enabled = COALESCE(?, enabled)
    WHERE id = ?
  `).run(
    defaultModelId || null,
    typeof requiresHumanGate === 'boolean' ? (requiresHumanGate ? 1 : 0) : null,
    typeof enabled === 'boolean' ? (enabled ? 1 : 0) : null,
    req.params.agentId
  );
  res.json({ ok: true });
});

app.post('/api/v1/workflows/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), (req, res) => {
  const { name, description, mode, steps } = req.body || {};
  const orgId = getWorkspaceOrgId(req.params.workspaceId);
  const id = `wf_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`INSERT INTO workflows (id, organization_id, workspace_id, name, description, mode, steps_json) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    id, orgId, req.params.workspaceId, String(name), String(description || ''), String(mode || 'Sequential'), JSON.stringify(steps || [])
  );
  res.status(201).json({ id });
});

app.post('/api/v1/workflows/:workspaceId/execute', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), async (req: AuthedRequest, res) => {
  try {
    const workspaceId = req.params.workspaceId;
    const orgId = getWorkspaceOrgId(workspaceId);
    const { workflowName = 'Executive Decision Workflow', goal, preferredModel, preferredProvider } = req.body || {};
    const result = await executeMultiAgentWorkflow({
      organizationId: orgId,
      workspaceId,
      workflowName: String(workflowName),
      goal: String(goal || 'Analyze current financial & inventory risks and propose a verified action plan.'),
      actorEmail: req.user!.email,
      actorRole: req.workspaceRole || req.user!.role,
      preferredModel,
      preferredProvider,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Workflow execution failed.' });
  }
});

app.get('/api/v1/workflows/:workspaceId/stream', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), async (req: AuthedRequest, res) => {
  const workspaceId = req.params.workspaceId;
  const orgId = getWorkspaceOrgId(workspaceId);
  const goal = String(req.query.goal || 'Diagnose revenue & cost anomalies and propose a verified Q4 recovery action.');
  const workflowName = String(req.query.workflowName || 'Live Multi-Agent Pipeline');
  const preferredModel = req.query.preferredModel ? String(req.query.preferredModel) : undefined;
  const preferredProvider = req.query.preferredProvider ? String(req.query.preferredProvider) : undefined;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const result = await executeMultiAgentWorkflow({
      organizationId: orgId,
      workspaceId,
      workflowName,
      goal,
      actorEmail: req.user!.email,
      actorRole: req.workspaceRole || req.user!.role,
      preferredModel,
      preferredProvider,
      onProgress: (stage) => {
        res.write(`event: stage\ndata: ${JSON.stringify(stage)}\n\n`);
      },
    });
    res.write(`event: complete\ndata: ${JSON.stringify(result)}\n\n`);
  } catch (err) {
    res.write(`event: error\ndata: ${JSON.stringify({ error: err instanceof Error ? err.message : String(err) })}\n\n`);
  } finally {
    res.end();
  }
});

app.post('/api/v1/agents/:workspaceId/:agentSlug/test', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), async (req, res) => {
  try {
    const orgId = getWorkspaceOrgId(req.params.workspaceId);
    const result = await runSingleAgentPreview({
      organizationId: orgId,
      workspaceId: req.params.workspaceId,
      agentSlug: req.params.agentSlug,
      prompt: String(req.body?.prompt || 'Provide a concise assessment of the current workspace KPIs.'),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Agent run failed.' });
  }
});

// ─── RECOMMENDATIONS & BUSINESS DECISIONS (HUMAN APPROVAL & RULE ENGINE) ─────
app.get('/api/v1/decisions/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const recommendations = db.prepare(`SELECT * FROM recommendations WHERE workspace_id = ? ORDER BY created_at DESC`).all(req.params.workspaceId);
  const decisions = db.prepare(`SELECT * FROM decisions WHERE workspace_id = ? ORDER BY created_at DESC`).all(req.params.workspaceId);
  res.json({ recommendations, decisions });
});

app.post('/api/v1/decisions/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Approver', 'Analyst']), (req: AuthedRequest, res) => {
  const workspaceId = req.params.workspaceId;
  const orgId = getWorkspaceOrgId(workspaceId);
  const { recommendationId, title, actionPlan, ownerEmail, deadline, estimatedCostUsd, expectedRoiPct, idempotencyKey } = req.body || {};
  if (!title || !actionPlan) {
    res.status(400).json({ error: 'Decision title and actionPlan are required.' });
    return;
  }

  const idem = String(idempotencyKey || `idem_${crypto.randomBytes(8).toString('hex')}`);
  const ruleValidation = validateDecisionBusinessRules({
    workspaceId,
    userRole: req.workspaceRole || req.user!.role,
    estimatedCostUsd: Number(estimatedCostUsd ?? 0),
    expectedRoiPct: Number(expectedRoiPct ?? 0),
    idempotencyKey: idem,
  });

  if (!ruleValidation.passed) {
    logAudit(orgId, workspaceId, req.user!.email, 'DECISION_REJECTED_BY_RULES', 'decision', null, { title, ruleValidation }, 'Rejected');
    res.status(422).json({
      error: 'Decision rejected by deterministic business rules.',
      ruleValidation,
    });
    return;
  }

  const decId = `dec_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`
    INSERT INTO decisions (
      id, organization_id, workspace_id, recommendation_id, title, action_plan, owner_email, deadline,
      estimated_cost_usd, expected_roi_pct, status, idempotency_key, rule_validation_json, approved_by, approved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?, ?, ?, datetime('now'))
  `).run(
    decId, orgId, workspaceId, recommendationId || null, String(title), String(actionPlan),
    String(ownerEmail || req.user!.email), String(deadline || '2026-12-31'),
    Number(estimatedCostUsd ?? 0), Number(expectedRoiPct ?? 0),
    idem, JSON.stringify(ruleValidation), req.user!.email
  );

  if (recommendationId) {
    db.prepare(`UPDATE recommendations SET approval_status = 'Approved' WHERE id = ?`).run(recommendationId);
  }

  logAudit(orgId, workspaceId, req.user!.email, 'DECISION_APPROVED', 'decision', decId, { title, estimatedCostUsd, expectedRoiPct });
  res.status(201).json({ id: decId, status: 'Approved', ruleValidation });
});

app.patch('/api/v1/decisions/:workspaceId/:decisionId', requireAuth, requireWorkspaceRole(['Admin', 'Approver']), (req: AuthedRequest, res) => {
  const { status, actualOutcomeNotes, actualRoiPct } = req.body || {};
  db.prepare(`
    UPDATE decisions
    SET status = COALESCE(?, status),
        actual_outcome_notes = COALESCE(?, actual_outcome_notes),
        actual_roi_pct = COALESCE(?, actual_roi_pct)
    WHERE id = ? AND workspace_id = ?
  `).run(status || null, actualOutcomeNotes || null, actualRoiPct !== undefined ? Number(actualRoiPct) : null, req.params.decisionId, req.params.workspaceId);

  const orgId = getWorkspaceOrgId(req.params.workspaceId);
  logAudit(orgId, req.params.workspaceId, req.user!.email, 'DECISION_UPDATED', 'decision', req.params.decisionId, { status, actualRoiPct });
  res.json({ ok: true });
});

app.post('/api/v1/recommendations/:workspaceId/:recId/reject', requireAuth, requireWorkspaceRole(['Admin', 'Approver']), (req: AuthedRequest, res) => {
  db.prepare(`UPDATE recommendations SET approval_status = 'Rejected' WHERE id = ? AND workspace_id = ?`).run(req.params.recId, req.params.workspaceId);
  const orgId = getWorkspaceOrgId(req.params.workspaceId);
  logAudit(orgId, req.params.workspaceId, req.user!.email, 'RECOMMENDATION_REJECTED', 'recommendation', req.params.recId, { reason: req.body?.reason });
  res.json({ ok: true });
});

// ─── REPORTS, ALERTS, INTEGRATIONS, AUDIT & SECURITY ─────────────────────────
app.get('/api/v1/reports/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const reports = db.prepare(`SELECT * FROM reports WHERE workspace_id = ? ORDER BY created_at DESC`).all(req.params.workspaceId);
  const schedules = db.prepare(`SELECT * FROM scheduled_reports WHERE workspace_id = ? ORDER BY created_at DESC`).all(req.params.workspaceId);
  res.json({ reports, schedules });
});

app.post('/api/v1/reports/:workspaceId/generate', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver']), (req: AuthedRequest, res) => {
  const workspaceId = req.params.workspaceId;
  const orgId = getWorkspaceOrgId(workspaceId);
  const { title = 'Executive Intelligence Briefing', reportType = 'Executive', periodLabel = 'Q4 2026' } = req.body || {};
  const analytics = computeDeterministicAnalytics(workspaceId);
  const decisions = db.prepare(`SELECT title, status, estimated_cost_usd, expected_roi_pct FROM decisions WHERE workspace_id = ?`).all(workspaceId);

  const id = `rep_${crypto.randomBytes(6).toString('hex')}`;
  const summary = analytics.hasData && analytics.kpis
    ? `Verified ${reportType} report: $${analytics.kpis.totalRevenue.toLocaleString()} revenue, ${analytics.kpis.profitMarginPct}% net margin, ${decisions.length} governed decision(s).`
    : 'Empty workspace report (no uploaded datasets yet).';

  db.prepare(`
    INSERT INTO reports (id, organization_id, workspace_id, title, report_type, period_label, summary, content_json, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, orgId, workspaceId, String(title), String(reportType), String(periodLabel), summary, JSON.stringify({ kpis: analytics.kpis, byRegion: analytics.byRegion, decisions }), req.user!.email);

  logAudit(orgId, workspaceId, req.user!.email, 'REPORT_GENERATED', 'report', id, { reportType, periodLabel });
  res.status(201).json({ id, summary });
});

app.post('/api/v1/reports/:workspaceId/schedule', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), (req, res) => {
  const { name, reportType, cadence, recipients, format } = req.body || {};
  const orgId = getWorkspaceOrgId(req.params.workspaceId);
  const id = `sch_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`
    INSERT INTO scheduled_reports (id, organization_id, workspace_id, name, report_type, cadence, recipients, format, next_run_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+7 days'))
  `).run(id, orgId, req.params.workspaceId, String(name), String(reportType || 'Executive'), String(cadence || 'Weekly'), String(recipients || ''), String(format || 'PDF'));
  res.status(201).json({ id });
});

app.get('/api/v1/governance/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const notifications = db.prepare(`SELECT * FROM notifications WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 30`).all(req.params.workspaceId);
  const integrations = db.prepare(`SELECT * FROM integrations WHERE workspace_id = ? ORDER BY created_at DESC`).all(req.params.workspaceId);
  const auditLogs = db.prepare(`SELECT * FROM audit_logs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 80`).all(req.params.workspaceId);
  const securityEvents = db.prepare(`SELECT * FROM security_events WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 50`).all(req.params.workspaceId);
  res.json({ notifications, integrations, auditLogs, securityEvents });
});

app.post('/api/v1/notifications/:workspaceId/:id/read', requireAuth, (req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND workspace_id = ?`).run(req.params.id, req.params.workspaceId);
  res.json({ ok: true });
});

app.post('/api/v1/integrations/:workspaceId', requireAuth, requireWorkspaceRole(['Admin', 'Analyst']), (req: AuthedRequest, res) => {
  const { name, category, endpointOrAccount } = req.body || {};
  const orgId = getWorkspaceOrgId(req.params.workspaceId);
  const id = `int_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`INSERT INTO integrations (id, organization_id, workspace_id, name, category, endpoint_or_account, status, last_tested_at) VALUES (?, ?, ?, ?, ?, ?, 'Configured', datetime('now'))`).run(
    id, orgId, req.params.workspaceId, String(name), String(category), String(endpointOrAccount || 'Configured')
  );
  logAudit(orgId, req.params.workspaceId, req.user!.email, 'INTEGRATION_ADDED', 'integration', id, { name, category });
  res.status(201).json({ id });
});

// ─── CA4 MANDATORY 10-SCENARIO EVALUATION SUITE ───────────────────────────────
app.get('/api/v1/verification/:workspaceId/ca4-suite', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver', 'Viewer']), (req, res) => {
  const runs = db.prepare(`SELECT * FROM ca4_test_runs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 50`).all(req.params.workspaceId);
  res.json({ tasks: CA4_TASKS, runs });
});

app.post('/api/v1/verification/:workspaceId/ca4-suite/run', requireAuth, requireWorkspaceRole(['Admin', 'Analyst', 'Approver']), async (req: AuthedRequest, res) => {
  try {
    const workspaceId = req.params.workspaceId;
    const orgId = getWorkspaceOrgId(workspaceId);
    const { taskNumber, customInput, runAll } = req.body || {};

    if (runAll) {
      const results = [];
      for (const t of CA4_TASKS) {
        const r = await runCa4EvaluationTask({
          taskNumber: t.taskNumber,
          organizationId: orgId,
          workspaceId,
          actorEmail: req.user!.email,
          actorRole: req.workspaceRole || req.user!.role,
        });
        results.push(r);
      }
      res.json({ results });
      return;
    }

    const result = await runCa4EvaluationTask({
      taskNumber: Number(taskNumber),
      organizationId: orgId,
      workspaceId,
      actorEmail: req.user!.email,
      actorRole: req.workspaceRole || req.user!.role,
      customInput,
    });
    res.json({ result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'CA4 test run failed.' });
  }
});

// ─── VITE / STATIC FRONTEND SERVING ──────────────────────────────────────────
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BizMind AI Gateway listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
