import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Download,
  GitBranch,
  Play,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, getAuthToken } from '../lib/api';
import type { ViewId } from '../types/bizmind';

interface AgentDef {
  id: string;
  slug: string;
  name: string;
  role_description: string;
  stage_order: number;
  default_model_id: string;
  permitted_tools_json: string;
  input_schema_json: string;
  output_schema_json: string;
  requires_human_gate: number;
  enabled: number;
}

interface WorkflowDef {
  id: string;
  name: string;
  description: string;
  mode: string;
  steps_json: string;
  created_at: string;
}

interface WorkflowRun {
  id: string;
  workflow_name: string;
  goal: string;
  status: string;
  trace_json: string;
  verification_json: string;
  rule_validation_json: string;
  total_latency_ms: number;
  total_cost_usd: number;
  created_by: string;
  created_at: string;
}

interface Ca4TaskDef {
  taskNumber: number;
  title: string;
  description: string;
  defaultInput: unknown;
  expectedBehavior: string;
}

interface Ca4RunRecord {
  id?: string;
  task_number: number;
  task_name: string;
  input_json: string;
  expected_behavior: string;
  actual_output_json: string;
  backend_evidence_json: string;
  db_evidence_json: string;
  explanation?: string;
  passed: number;
  created_at?: string;
}

export function MultiAgentViews({
  mode,
  onNavigate,
}: {
  mode: 'center' | 'config' | 'builder' | 'monitor' | 'verification';
  onNavigate: (v: ViewId) => void;
}) {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();

  const [agents, setAgents] = useState<AgentDef[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowDef[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);

  // Single agent test
  const [testingSlug, setTestingSlug] = useState<string | null>(null);
  const [agentPrompt, setAgentPrompt] = useState('Assess Q4 regional revenue stability and inventory carrying risk.');
  const [agentTestResult, setAgentTestResult] = useState<unknown>(null);

  // Workflow builder
  const [wfName, setWfName] = useState('Q4 Financial + Supply Chain Pipeline');
  const [wfDesc, setWfDesc] = useState('Sequential 14-agent orchestration with deterministic KPI grounding and cross-model verification.');
  const [wfMode, setWfMode] = useState('Sequential');
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([
    'orchestrator',
    'data-cleaner',
    'kpi-calculator',
    'anomaly-detector',
    'strategist',
    'verification',
    'governance-audit',
  ]);

  // Live SSE Monitor
  const [goalInput, setGoalInput] = useState(
    'Investigate revenue margin compression, inspect inventory stockouts, and propose a verified action under $100,000.'
  );
  const [monitorModels, setMonitorModels] = useState<Array<{ modelId: string; displayName: string; providerSlug: string }>>([]);
  const [monitorSelectedModel, setMonitorSelectedModel] = useState<string>('auto');
  const [streaming, setStreaming] = useState(false);
  const [liveStages, setLiveStages] = useState<Array<Record<string, unknown>>>([]);
  const [latestComplete, setLatestComplete] = useState<Record<string, unknown> | null>(null);

  // CA4 10-scenario suite
  const [ca4Tasks, setCa4Tasks] = useState<Ca4TaskDef[]>([]);
  const [ca4Runs, setCa4Runs] = useState<Ca4RunRecord[]>([]);
  const [runningTask, setRunningTask] = useState<number | 'all' | null>(null);
  const [customInputs, setCustomInputs] = useState<Record<number, string>>({});

  const loadAgentWorkspace = async () => {
    if (!activeWorkspace) return;
    try {
      const res = await apiRequest<{ agents: AgentDef[]; workflows: WorkflowDef[]; runs: WorkflowRun[] }>(
        `/api/v1/agents/${activeWorkspace.id}`
      );
      setAgents(res.agents || []);
      setWorkflows(res.workflows || []);
      setRuns(res.runs || []);
    } catch {
      // silent
    }
  };

  const loadCa4Suite = async () => {
    if (!activeWorkspace) return;
    try {
      const res = await apiRequest<{ tasks: Ca4TaskDef[]; runs: Ca4RunRecord[] }>(
        `/api/v1/verification/${activeWorkspace.id}/ca4-suite`
      );
      setCa4Tasks(res.tasks || []);
      setCa4Runs(res.runs || []);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    loadAgentWorkspace();
    if (mode === 'verification') loadCa4Suite();
    if (mode === 'monitor' && activeWorkspace) {
      apiRequest<{ models: Array<{ modelId: string; displayName: string; providerSlug: string }> }>(
        `/api/v1/models/${activeWorkspace.id}`
      )
        .then((res) => setMonitorModels(res.models || []))
        .catch(() => {});
    }
  }, [activeWorkspace?.id, mode]);

  const handleTestAgent = async (slug: string) => {
    if (!activeWorkspace) return;
    setTestingSlug(slug);
    try {
      const res = await apiRequest(`/api/v1/agents/${activeWorkspace.id}/${slug}/test`, {
        method: 'POST',
        body: JSON.stringify({ prompt: agentPrompt }),
      });
      setAgentTestResult(res);
      addToast('Agent Run Complete', `Agent "${slug}" returned validated JSON.`, 'success');
    } catch (err) {
      addToast('Agent Run Error', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setTestingSlug(null);
    }
  };

  const handleToggleAgent = async (agent: AgentDef, patch: { enabled?: boolean; requiresHumanGate?: boolean; defaultModelId?: string }) => {
    try {
      await apiRequest(`/api/v1/agents/${agent.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      addToast('Agent Updated', `${agent.name} configuration saved.`, 'success');
      loadAgentWorkspace();
    } catch (err) {
      addToast('Update Failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleSaveWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace) return;
    try {
      await apiRequest(`/api/v1/workflows/${activeWorkspace.id}`, {
        method: 'POST',
        body: JSON.stringify({
          name: wfName,
          description: wfDesc,
          mode: wfMode,
          steps: selectedSlugs,
        }),
      });
      addToast('Workflow Saved', `"${wfName}" added to orchestrator.`, 'success');
      loadAgentWorkspace();
      onNavigate('workflow-monitor');
    } catch (err) {
      addToast('Save Failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const startLiveSsePipeline = () => {
    if (!activeWorkspace || streaming) return;
    const token = getAuthToken();
    if (!token) {
      addToast('Auth Required', 'Please sign in again to stream workflow events.', 'error');
      return;
    }

    setLiveStages([]);
    setLatestComplete(null);
    setStreaming(true);

    const chosen = monitorSelectedModel !== 'auto'
      ? monitorModels.find((m) => m.modelId === monitorSelectedModel)
      : undefined;

    const url = `/api/v1/workflows/${activeWorkspace.id}/stream?token=${encodeURIComponent(
      token
    )}&goal=${encodeURIComponent(goalInput)}&workflowName=${encodeURIComponent(wfName)}${
      chosen ? `&preferredModel=${encodeURIComponent(chosen.modelId)}&preferredProvider=${encodeURIComponent(chosen.providerSlug)}` : ''
    }`;

    const evtSource = new EventSource(url);
    evtSource.addEventListener('stage', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data);
        setLiveStages((prev) => [...prev, parsed]);
      } catch {
        // ignore
      }
    });
    evtSource.addEventListener('complete', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data);
        setLatestComplete(parsed);
      } catch {
        // ignore
      }
      evtSource.close();
      setStreaming(false);
      loadAgentWorkspace();
      addToast('14-Agent Pipeline Finished', 'Trace, verification & business rule checks committed.', 'success');
    });
    evtSource.addEventListener('error', () => {
      evtSource.close();
      setStreaming(false);
      loadAgentWorkspace();
    });
  };

  const runCa4Task = async (taskNumber?: number) => {
    if (!activeWorkspace) return;
    setRunningTask(taskNumber ?? 'all');
    try {
      let customInput: unknown = undefined;
      if (taskNumber && customInputs[taskNumber]) {
        try {
          customInput = JSON.parse(customInputs[taskNumber]);
        } catch {
          customInput = customInputs[taskNumber];
        }
      }
      await apiRequest(`/api/v1/verification/${activeWorkspace.id}/ca4-suite/run`, {
        method: 'POST',
        body: JSON.stringify(taskNumber ? { taskNumber, customInput } : { runAll: true }),
      });
      await loadCa4Suite();
      addToast(
        taskNumber ? `CA4 Task ${taskNumber} Verified` : 'All 10 CA4 Tasks Executed',
        'Backend & SQL evidence stored in ca4_test_runs.',
        'success'
      );
    } catch (err) {
      addToast('CA4 Execution Error', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setRunningTask(null);
    }
  };

  const exportCa4EvidenceJson = () => {
    const blob = new Blob([JSON.stringify({ workspaceId: activeWorkspace?.id, runs: ca4Runs }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bizmind_ca4_evidence_${activeWorkspace?.id || 'workspace'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (mode === 'verification') {
    const latestByTask = new Map<number, Ca4RunRecord>();
    for (const r of ca4Runs) {
      if (!latestByTask.has(r.task_number)) latestByTask.set(r.task_number, r);
    }
    const passedCount = Array.from(latestByTask.values()).filter((r) => r.passed === 1).length;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">Verification Center & CA4 10-Scenario Suite</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Live executable harness proving all 10 mandatory CSB312 CA4 evaluation tasks with persisted backend and SQL database evidence.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={exportCa4EvidenceJson}
              className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export Evidence JSON
            </button>
            <button
              onClick={() => runCa4Task(undefined)}
              disabled={runningTask !== null}
              className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              {runningTask === 'all' ? 'Executing All 10 Tasks...' : 'Run All 10 Mandatory Tasks'}
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729]">
            <p className="text-xs text-slate-500">Mandatory CA4 Tasks</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{ca4Tasks.length}</p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729]">
            <p className="text-xs text-slate-500">Verified Passing (Latest)</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-500 mt-1">
              {passedCount} / {ca4Tasks.length}
            </p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729]">
            <p className="text-xs text-slate-500">Total Logged Runs</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{ca4Runs.length}</p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729]">
            <p className="text-xs text-slate-500">Evidence Store</p>
            <p className="text-sm font-semibold font-mono mt-2">ca4_test_runs + audit_logs</p>
          </div>
        </div>

        {/* 10 Tasks Cards */}
        <div className="space-y-4">
          {ca4Tasks.map((t) => {
            const latest = latestByTask.get(t.taskNumber);
            const isRunning = runningTask === t.taskNumber || runningTask === 'all';
            return (
              <div
                key={t.taskNumber}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-indigo-400">TASK {t.taskNumber}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">CSB312 Mandatory Evaluation</span>
                      {latest && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className={latest.passed ? 'text-emerald-500 font-semibold' : 'text-red-500 font-semibold'}>
                            {latest.passed ? 'PASS' : 'FAIL'}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold">{t.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.description}</p>
                  </div>

                  <button
                    onClick={() => runCa4Task(t.taskNumber)}
                    disabled={isRunning}
                    className="px-3.5 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isRunning ? 'Running...' : 'Execute & Verify'}
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-slate-500">Test Input (Editable JSON)</p>
                    <textarea
                      rows={3}
                      value={
                        customInputs[t.taskNumber] ?? JSON.stringify(t.defaultInput, null, 2)
                      }
                      onChange={(e) =>
                        setCustomInputs((prev) => ({ ...prev, [t.taskNumber]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1020] p-2.5 font-mono text-[11px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-slate-500">Expected Deterministic Behavior</p>
                    <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1020] text-xs h-[78px] overflow-y-auto">
                      {t.expectedBehavior}
                    </div>
                  </div>
                </div>

                {latest && (
                  <div className="space-y-2.5 pt-1">
                    {latest.explanation && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#141D31] border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                        {latest.explanation}
                      </p>
                    )}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#141D31] border border-slate-200 dark:border-slate-800">
                        <p className="text-[11px] font-medium text-slate-500 mb-1">Actual Output</p>
                        <pre className="text-[11px] font-mono overflow-x-auto max-h-36 whitespace-pre-wrap">
                          {latest.actual_output_json}
                        </pre>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#141D31] border border-slate-200 dark:border-slate-800">
                        <p className="text-[11px] font-medium text-slate-500 mb-1">Backend Evidence</p>
                        <pre className="text-[11px] font-mono overflow-x-auto max-h-36 whitespace-pre-wrap">
                          {latest.backend_evidence_json}
                        </pre>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#141D31] border border-slate-200 dark:border-slate-800">
                        <p className="text-[11px] font-medium text-slate-500 mb-1">Database Proof</p>
                        <pre className="text-[11px] font-mono text-emerald-500 overflow-x-auto max-h-36 whitespace-pre-wrap">
                          {latest.db_evidence_json}
                        </pre>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'config') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">Agent Configuration</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Assign primary model routes, toggle human-in-the-loop approval gates, and activate/pause individual agents.
            </p>
          </div>
          <button
            onClick={() => onNavigate('agent-center')}
            className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            View Agent Schemas
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="p-3.5">#</th>
                <th className="p-3.5">Agent</th>
                <th className="p-3.5">Assigned Model</th>
                <th className="p-3.5">Human Gate</th>
                <th className="p-3.5">Enabled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {agents.map((a) => (
                <tr key={a.id}>
                  <td className="p-3.5 font-mono text-slate-400">{a.stage_order}</td>
                  <td className="p-3.5">
                    <p className="font-semibold">{a.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{a.role_description}</p>
                  </td>
                  <td className="p-3.5">
                    <select
                      value={a.default_model_id}
                      onChange={(e) => handleToggleAgent(a, { defaultModelId: e.target.value })}
                      className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-2.5 py-1.5 text-xs font-mono"
                    >
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                      <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                      <option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile</option>
                      <option value="meta-llama/llama-3.3-70b-instruct:free">openrouter/llama-3.3-70b</option>
                    </select>
                  </td>
                  <td className="p-3.5">
                    <button
                      onClick={() => handleToggleAgent(a, { requiresHumanGate: a.requires_human_gate !== 1 })}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                        a.requires_human_gate === 1
                          ? 'border-amber-500/40 text-amber-500 bg-amber-500/10'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {a.requires_human_gate === 1 ? 'Gate Required' : 'Auto-Pass'}
                    </button>
                  </td>
                  <td className="p-3.5">
                    <button
                      onClick={() => handleToggleAgent(a, { enabled: a.enabled !== 1 })}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                        a.enabled === 1
                          ? 'border-emerald-500/40 text-emerald-500 bg-emerald-500/10'
                          : 'border-red-500/40 text-red-500 bg-red-500/10'
                      }`}
                    >
                      {a.enabled === 1 ? 'Active' : 'Paused'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'builder') {
    const toggleStep = (slug: string) => {
      setSelectedSlugs((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">Workflow Builder</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Compose Sequential, Parallel, or Conditional agent DAGs over the 14 specialized BizMind agents.
            </p>
          </div>
          <button
            onClick={() => onNavigate('workflow-monitor')}
            className="px-3.5 py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold"
          >
            Open Live Monitor
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSaveWorkflow}
            className="lg:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-4"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-indigo-400" />
              Create Multi-Agent Workflow
            </h2>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Workflow Name</label>
              <input
                value={wfName}
                onChange={(e) => setWfName(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Execution Mode</label>
              <select
                value={wfMode}
                onChange={(e) => setWfMode(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs"
              >
                <option value="Sequential">Sequential Pipeline (Shared Memory Trace)</option>
                <option value="Parallel">Parallel Domain Analytics + Aggregator</option>
                <option value="Conditional">Conditional Risk-Gated Escalation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Description</label>
              <textarea
                value={wfDesc}
                onChange={(e) => setWfDesc(e.target.value)}
                rows={2}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] p-2.5 text-xs"
              />
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-2">Included Agent Stages ({selectedSlugs.length})</p>
              <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                {agents.map((a) => (
                  <label
                    key={a.id}
                    className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141D31] text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSlugs.includes(a.slug)}
                      onChange={() => toggleStep(a.slug)}
                      className="accent-indigo-600"
                    />
                    <span className="truncate">{a.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Save Workflow Definition
            </button>
          </form>

          <div className="lg:col-span-6 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
            <h2 className="text-sm font-semibold">Saved Workspace Workflows</h2>
            <div className="space-y-3">
              {workflows.map((w) => {
                let steps: string[] = [];
                try {
                  steps = JSON.parse(w.steps_json);
                } catch {
                  steps = [];
                }
                return (
                  <div
                    key={w.id}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141D31] space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">{w.name}</p>
                      <span className="text-xs font-mono text-indigo-400">{w.mode}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{w.description}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      Stages: {steps.join(' → ')}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'monitor') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">Live Workflow Monitor (SSE Pipeline)</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Real-time Server-Sent Events trace of the 13-stage workflow: Preprocessing → Routing → Schema Validation → Multi-Model Verification → Business Rules → Audit.
            </p>
          </div>
          <button
            onClick={() => onNavigate('verification-center')}
            className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            Open CA4 Verification Suite
          </button>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
          <label className="block text-xs font-medium text-slate-500">Executive Pipeline Goal & Model Routing</label>
          <div className="flex flex-col lg:flex-row gap-3">
            <input
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs"
            />
            <select
              aria-label="Workflow model routing"
              value={monitorSelectedModel}
              onChange={(e) => setMonitorSelectedModel(e.target.value)}
              className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs font-mono"
            >
              <option value="auto">Auto (Backend Selects Optimal)</option>
              {monitorModels.map((m) => (
                <option key={m.modelId} value={m.modelId}>
                  {m.displayName} ({m.providerSlug})
                </option>
              ))}
            </select>
            <button
              onClick={startLiveSsePipeline}
              disabled={streaming}
              className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {streaming ? 'Streaming SSE Stages...' : 'Execute Live SSE Workflow'}
            </button>
          </div>
        </div>

        {(liveStages.length > 0 || latestComplete) && (
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Terminal className="w-4 h-4 text-emerald-500" />
              Live Agent Execution Trace
            </h2>
            <div className="space-y-2">
              {liveStages.map((s, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-[#141D31] border border-slate-200 dark:border-slate-800 text-xs"
                >
                  <div>
                    <p className="font-semibold">
                      {String(s.agentName || s.stage)} · <span className="font-mono text-indigo-400">{String(s.modelUsed || 'Deterministic')}</span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">{String(s.summary || s.outputPreview || '')}</p>
                  </div>
                  <span className="font-mono tabular-nums text-emerald-500 shrink-0">
                    {String(s.status || 'Completed')} ({Number(s.latencyMs || 0)} ms)
                  </span>
                </div>
              ))}
            </div>
            {latestComplete && (
              <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1">
                <p className="font-semibold text-emerald-500">Pipeline Committed to Database</p>
                <p>Run ID: <span className="font-mono">{String(latestComplete.runId)}</span> · Status: {String(latestComplete.status)}</p>
              </div>
            )}
          </div>
        )}

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-400" />
            Persisted Workflow Run History
          </h2>
          <div className="space-y-2.5">
            {runs.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141D31] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 max-w-2xl">
                  <p className="font-semibold">{r.workflow_name}</p>
                  <p className="text-slate-500 dark:text-slate-400">{r.goal}</p>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span>{r.total_latency_ms} ms</span>
                  <span>${Number(r.total_cost_usd || 0).toFixed(4)}</span>
                  <span className="text-emerald-500 font-semibold">{r.status}</span>
                </div>
              </div>
            ))}
            {runs.length === 0 && (
              <p className="text-xs text-slate-500">No workflow runs executed in this workspace yet.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // mode === 'center' (14-Agent Directory & Single-Agent Schema Tester)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Multi-Agent Orchestration Center (14 Specialized Agents)</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Inspect strict JSON contracts, permitted tools, and run live individual agent previews.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate('agent-config')}
            className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5" />
            Configure Gates
          </button>
          <button
            onClick={() => onNavigate('workflow-monitor')}
            className="px-3.5 py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            Run Full Pipeline
          </button>
        </div>
      </div>

      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-2">
        <label className="block text-xs font-medium text-slate-500">Single-Agent Sandbox Test Input</label>
        <input
          value={agentPrompt}
          onChange={(e) => setAgentPrompt(e.target.value)}
          className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs"
        />
        {agentTestResult !== null && (
          <pre className="mt-2 p-3 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 text-[11px] font-mono overflow-x-auto max-h-56">
            {JSON.stringify(agentTestResult, null, 2)}
          </pre>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {agents.map((a) => (
          <div
            key={a.id}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] flex flex-col justify-between space-y-3"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono text-indigo-400">STAGE {a.stage_order}</span>
                <span className={a.enabled === 1 ? 'text-[11px] text-emerald-500' : 'text-[11px] text-red-500'}>
                  {a.enabled === 1 ? 'Active' : 'Paused'}
                </span>
              </div>
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Bot className="w-4 h-4 text-indigo-400 shrink-0" />
                {a.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{a.role_description}</p>
              <div className="text-[11px] font-mono text-slate-500 pt-1 space-y-1">
                <p>Model: {a.default_model_id}</p>
                <p>Tools: {a.permitted_tools_json}</p>
                <p>Output: {a.output_schema_json}</p>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                {a.requires_human_gate === 1 ? 'Human Gate: ON' : 'Auto-Pass'}
              </span>
              <button
                onClick={() => handleTestAgent(a.slug)}
                disabled={testingSlug === a.slug}
                className="px-3 py-1.5 rounded bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-400 text-xs font-semibold"
              >
                {testingSlug === a.slug ? 'Running...' : 'Test Agent'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
