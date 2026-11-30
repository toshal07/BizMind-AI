import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lightbulb, Play, Save, Sliders } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { ViewId } from '../types/bizmind';

interface RecommendationItem {
  id: string;
  category: string;
  title: string;
  problem: string;
  evidence_json: string;
  proposed_action: string;
  expected_impact: string;
  estimated_cost_usd: number;
  priority: string;
  risk_level: string;
  confidence: number;
  assumptions_json: string;
  limitations: string;
  verification_status: string;
  approval_status: string;
}

export function StrategySimulatorViews({
  mode,
  onNavigate,
}: {
  mode: 'recommendations' | 'simulator';
  onNavigate: (v: ViewId) => void;
}) {
  const { activeWorkspace, user } = useAuth();
  const { addToast } = useToast();
  const [recs, setRecs] = useState<RecommendationItem[]>([]);

  // Simulator controls
  const [inputs, setInputs] = useState({
    priceChangePct: 5,
    volumeChangePct: 8,
    marketingChangePct: 10,
    opexChangePct: -4,
    inventoryBufferPct: 5,
    employeeCostChangePct: 2,
    customerGrowthPct: 12,
  });
  const [simResult, setSimResult] = useState<{
    baseline: { revenue: number; expenses: number; netProfit: number; marginPct: number };
    expected: { revenue: number; expenses: number; netProfit: number; marginPct: number };
    bestCase: { revenue: number; expenses: number; netProfit: number; marginPct: number };
    worstCase: { revenue: number; expenses: number; netProfit: number; marginPct: number };
    monteCarlo: { trials: number; p10: number; p50: number; p90: number; histogram: Array<{ bucket: string; count: number }> };
    breakEvenCurve: Array<{ volumeDelta: string; revenue: number; totalCost: number }>;
  } | null>(null);
  const [savedScenarios, setSavedScenarios] = useState<Array<{ id: string; name: string; created_at: string }>>([]);
  const [scenarioName, setScenarioName] = useState('Q4 Margin Expansion');

  useEffect(() => {
    if (!activeWorkspace) return;
    if (mode === 'recommendations') {
      apiRequest<{ recommendations: RecommendationItem[] }>(`/api/v1/decisions/${activeWorkspace.id}`)
        .then((res) => setRecs(res.recommendations || []))
        .catch(() => {});
    } else {
      runSim(false);
      apiRequest<{ scenarios: typeof savedScenarios }>(`/api/v1/simulations/${activeWorkspace.id}`)
        .then((res) => setSavedScenarios(res.scenarios || []))
        .catch(() => {});
    }
  }, [activeWorkspace?.id, mode]);

  const runSim = async (save = false) => {
    if (!activeWorkspace) return;
    const res = await apiRequest<typeof simResult>(`/api/v1/simulations/${activeWorkspace.id}/what-if`, {
      method: 'POST',
      body: JSON.stringify({ ...inputs, save, name: scenarioName }),
    });
    setSimResult(res);
    if (save) {
      addToast('Scenario Saved', `"${scenarioName}" saved with Monte Carlo distribution.`, 'success');
      const list = await apiRequest<{ scenarios: typeof savedScenarios }>(`/api/v1/simulations/${activeWorkspace.id}`);
      setSavedScenarios(list.scenarios || []);
    }
  };

  const promoteToDecision = async (rec: RecommendationItem) => {
    if (!activeWorkspace) return;
    try {
      await apiRequest(`/api/v1/decisions/${activeWorkspace.id}`, {
        method: 'POST',
        body: JSON.stringify({
          recommendationId: rec.id,
          title: rec.title,
          actionPlan: rec.proposed_action,
          ownerEmail: user?.email,
          deadline: '2026-12-31',
          estimatedCostUsd: rec.estimated_cost_usd,
          expectedRoiPct: 18,
          idempotencyKey: `idem_rec_${rec.id}`,
        }),
      });
      addToast('Decision Approved & Logged', 'Passed deterministic business rules and committed.', 'success');
      onNavigate('decision-approval');
    } catch (err) {
      addToast('Rule Validation Blocked', err instanceof Error ? err.message : 'Rejected by policy', 'warning');
    }
  };

  if (mode === 'recommendations') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">AI Business Recommendations</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Evidence-backed strategic proposals with explicit assumptions, cost estimates, confidence scores, and human approval gates.
            </p>
          </div>
          <button onClick={() => onNavigate('workflow-monitor')} className="px-4 py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold">
            Generate New via Multi-Agent Pipeline
          </button>
        </div>

        <div className="space-y-4">
          {recs.map((rec) => {
            const ev = JSON.parse(rec.evidence_json || '[]') as string[];
            const assump = JSON.parse(rec.assumptions_json || '[]') as string[];
            return (
              <div key={rec.id} className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                      <span>{rec.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>Priority: {rec.priority}</span>
                      <span aria-hidden="true">·</span>
                      <span>Risk: {rec.risk_level}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">Confidence: {Math.round(rec.confidence * 100)}%</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold mt-1">{rec.title}</h3>
                  </div>
                  <span className="text-xs font-mono text-indigo-500">
                    {rec.verification_status} · {rec.approval_status}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-2">
                    <p><span className="font-semibold">Problem:</span> {rec.problem}</p>
                    <p><span className="font-semibold">Proposed Action:</span> {rec.proposed_action}</p>
                    <p><span className="font-semibold">Expected Impact:</span> <span className="text-emerald-500 font-medium">{rec.expected_impact}</span></p>
                    <p className="font-mono"><span className="font-sans font-semibold">Estimated Cost:</span> ${rec.estimated_cost_usd.toLocaleString()}</p>
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold">Supporting Evidence:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-500 dark:text-slate-400">
                      {ev.map((e, i) => <li key={i}>{e}</li>)}
                    </ul>
                    <p className="font-semibold pt-1">Assumptions & Limitations:</p>
                    <p className="text-slate-500 dark:text-slate-400">{assump.join('; ')} — {rec.limitations}</p>
                  </div>
                </div>

                {rec.approval_status === 'Pending' && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
                    <button onClick={() => promoteToDecision(rec)} className="px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Validate Rules & Approve Decision
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {recs.length === 0 && (
            <div className="p-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] text-center text-xs text-slate-500">
              <Lightbulb className="w-6 h-6 mx-auto mb-2 text-indigo-500" />
              No recommendations in this workspace yet. Run the Multi-Agent Workflow to generate verified proposals.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">What-If & Monte Carlo Simulator</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Simulated scenario projections clearly separated from actual historical ledger data.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input value={scenarioName} onChange={(e) => setScenarioName(e.target.value)} className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141D31] text-xs" />
          <button onClick={() => runSim(true)} className="px-3.5 py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5" /> Save Scenario
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-4">
          <h3 className="font-display text-sm font-semibold flex items-center gap-2"><Sliders className="w-4 h-4 text-indigo-500" /> Operational Levers (Simulated)</h3>
          {[
            ['priceChangePct', 'Product Price Delta (%)', -25, 35],
            ['volumeChangePct', 'Sales Volume Delta (%)', -30, 50],
            ['marketingChangePct', 'Marketing Spend Delta (%)', -40, 60],
            ['opexChangePct', 'Operating Expense Delta (%)', -30, 30],
            ['inventoryBufferPct', 'Inventory Buffer Delta (%)', -20, 40],
            ['employeeCostChangePct', 'Workforce Cost Delta (%)', -15, 25],
            ['customerGrowthPct', 'Customer Growth Delta (%)', -20, 50],
          ].map(([key, label, min, max]) => {
            const val = inputs[key as keyof typeof inputs];
            return (
              <div key={String(key)} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span>{String(label)}</span>
                  <span className="font-mono font-semibold text-indigo-500">{val > 0 ? `+${val}%` : `${val}%`}</span>
                </div>
                <input
                  type="range"
                  min={Number(min)}
                  max={Number(max)}
                  value={val}
                  onChange={(e) => setInputs((prev) => ({ ...prev, [String(key)]: Number(e.target.value) }))}
                  className="w-full"
                />
              </div>
            );
          })}
          <button onClick={() => runSim(false)} className="w-full py-2.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-2">
            <Play className="w-3.5 h-3.5" /> Run 1,000-Trial Monte Carlo
          </button>
        </div>

        <div className="lg:col-span-8 space-y-4">
          {simResult && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  ['Baseline Actual', simResult.baseline.netProfit, `${simResult.baseline.marginPct}% margin`],
                  ['Expected Case', simResult.expected.netProfit, `${simResult.expected.marginPct}% margin`],
                  ['Best Case', simResult.bestCase.netProfit, `${simResult.bestCase.marginPct}% margin`],
                  ['Worst Case', simResult.worstCase.netProfit, `${simResult.worstCase.marginPct}% margin`],
                ].map(([label, profit, sub]) => (
                  <div key={String(label)} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
                    <p className="text-xs text-slate-500">{String(label)}</p>
                    <p className="font-display text-xl font-bold mt-1 tabular-nums">${Number(profit).toLocaleString()}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{String(sub)}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
                  <h3 className="font-display text-sm font-semibold mb-1">Monte Carlo Net Profit Distribution</h3>
                  <p className="text-xs font-mono text-slate-500 mb-3">
                    P10: ${simResult.monteCarlo.p10.toLocaleString()} · P50: ${simResult.monteCarlo.p50.toLocaleString()} · P90: ${simResult.monteCarlo.p90.toLocaleString()}
                  </p>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={simResult.monteCarlo.histogram}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                        <XAxis dataKey="bucket" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                        <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} />
                        <Tooltip contentStyle={{ backgroundColor: '#141D31', borderColor: '#334155', borderRadius: 8, fontSize: 12 }} />
                        <Bar dataKey="count" name="Trials" fill="#6366F1" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
                  <h3 className="font-display text-sm font-semibold mb-3">Break-Even Volume Sensitivity</h3>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={simResult.breakEvenCurve}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                        <XAxis dataKey="volumeDelta" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                        <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                        <Tooltip contentStyle={{ backgroundColor: '#141D31', borderColor: '#334155', borderRadius: 8, fontSize: 12 }} />
                        <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#10B981" strokeWidth={2} />
                        <Line type="monotone" dataKey="totalCost" name="Total Cost" stroke="#EF4444" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </>
          )}

          {savedScenarios.length > 0 && (
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
              <h4 className="text-xs font-semibold mb-2">Saved Scenarios</h4>
              <div className="flex flex-wrap gap-2 text-xs">
                {savedScenarios.map((s) => (
                  <span key={s.id} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700">{s.name}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
