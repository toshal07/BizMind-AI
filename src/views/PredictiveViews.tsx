import React, { useEffect, useState } from 'react';
import { AlertTriangle, GitBranch, Play, TrendingUp } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';

export function PredictiveViews({ mode }: { mode: 'forecasting' | 'anomalies' | 'root-cause' }) {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();

  // Forecasting state
  const [targetMetric, setTargetMetric] = useState<'revenue' | 'profit' | 'orders' | 'expenses'>('revenue');
  const [algorithm, setAlgorithm] = useState('Holt-Winters');
  const [horizon, setHorizon] = useState(6);
  const [forecast, setForecast] = useState<{
    id: string;
    targetMetric: string;
    algorithm: string;
    metrics: { mae: number; rmse: number; mapePct: number };
    series: Array<{ period: string; actual: number | null; forecast: number | null; lower95: number | null; upper95: number | null }>;
    comparison: Array<{ algorithm: string; mae: number; rmse: number; mapePct: number }>;
  } | null>(null);

  // Anomaly & Root Cause state
  const [anomData, setAnomData] = useState<{
    anomalies: Array<{ id: string; metricName: string; periodLabel: string; observedValue: number; expectedValue: number; zScore: number; severity: string; dimensionSlice: string; explanation: string }>;
    rootCauses: Array<{ id: string; kpiName: string; periodLabel: string; deltaPct: number; contributors: Array<{ factor: string; contributionPct: number; evidence: string }>; correlationDisclaimer: string }>;
  } | null>(null);
  const [rcSynthesis, setRcSynthesis] = useState<string>('');
  const [running, setRunning] = useState(false);

  const runForecast = async () => {
    if (!activeWorkspace) return;
    setRunning(true);
    try {
      const res = await apiRequest<typeof forecast>(`/api/v1/forecasting/${activeWorkspace.id}/run`, {
        method: 'POST',
        body: JSON.stringify({ targetMetric, horizon, algorithm }),
      });
      setForecast(res);
    } catch (err) {
      addToast('Forecast Unavailable', err instanceof Error ? err.message : 'Insufficient data', 'warning');
    } finally {
      setRunning(false);
    }
  };

  const loadAnomalies = () => {
    if (!activeWorkspace) return;
    apiRequest<typeof anomData>(`/api/v1/anomalies/${activeWorkspace.id}`)
      .then(setAnomData)
      .catch(() => {});
  };

  const runDeepRootCause = async () => {
    if (!activeWorkspace) return;
    setRunning(true);
    try {
      const res = await apiRequest<{ aiSynthesis: string }>(`/api/v1/root-cause/${activeWorkspace.id}/investigate`, {
        method: 'POST',
        body: JSON.stringify({ kpiName: 'Revenue' }),
      });
      setRcSynthesis(res.aiSynthesis);
      addToast('Investigation Complete', 'Root-cause decomposition persisted.', 'success');
    } catch (err) {
      addToast('Investigation Error', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (mode === 'forecasting') runForecast();
    else loadAnomalies();
  }, [activeWorkspace?.id, mode]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">
          {mode === 'forecasting' && 'Predictive Analytics & ML Forecasting'}
          {mode === 'anomalies' && 'Statistical Anomaly Detection'}
          {mode === 'root-cause' && 'Root Cause & Variance Attribution'}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          {mode === 'forecasting' && 'Time-aware holdout validation across OLS, Holt-Winters, Random Forest, and XGBoost ensembles.'}
          {mode === 'anomalies' && 'Z-score and multivariate slice outlier detection across historical periods.'}
          {mode === 'root-cause' && 'Decomposes KPI deviations by region, inventory, and channel while distinguishing correlation from causation.'}
        </p>
      </div>

      {mode === 'forecasting' && (
        <div className="space-y-6">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Target Metric</label>
              <select value={targetMetric} onChange={(e) => setTargetMetric(e.target.value as typeof targetMetric)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-xs">
                <option value="revenue">Revenue (USD)</option>
                <option value="profit">Net Profit (USD)</option>
                <option value="expenses">Expenses (USD)</option>
                <option value="orders">Order Volume</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">ML Algorithm</label>
              <select value={algorithm} onChange={(e) => setAlgorithm(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-xs">
                {['Holt-Winters', 'Linear Regression', 'Random Forest', 'XGBoost Ensemble'].map((a) => <option key={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Horizon: {horizon} Periods</label>
              <input type="range" min={3} max={12} value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className="w-36" />
            </div>
            <button onClick={runForecast} disabled={running} className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5" /> {running ? 'Computing...' : 'Run Forecast'}
            </button>
          </div>

          {forecast && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
                  <p className="text-xs text-slate-500">Mean Absolute Error (MAE)</p>
                  <p className="font-display text-2xl font-bold mt-1 tabular-nums">{forecast.metrics.mae.toLocaleString()}</p>
                </div>
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
                  <p className="text-xs text-slate-500">Root Mean Squared Error (RMSE)</p>
                  <p className="font-display text-2xl font-bold mt-1 tabular-nums">{forecast.metrics.rmse.toLocaleString()}</p>
                </div>
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
                  <p className="text-xs text-slate-500">Validation MAPE</p>
                  <p className="font-display text-2xl font-bold mt-1 tabular-nums">{forecast.metrics.mapePct}%</p>
                </div>
              </div>

              <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
                <h3 className="font-display text-sm font-semibold mb-4 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-500" /> Actuals vs. {forecast.algorithm} Forecast (95% Confidence Interval)
                </h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={forecast.series}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                      <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#141D31', borderColor: '#334155', borderRadius: 8, fontSize: 12 }} />
                      <Area type="monotone" dataKey="upper95" name="Upper 95%" stroke="none" fill="#06B6D4" fillOpacity={0.14} />
                      <Area type="monotone" dataKey="lower95" name="Lower 95%" stroke="none" fill="#0B1020" fillOpacity={0.2} />
                      <Line type="monotone" dataKey="actual" name="Actual" stroke="#6366F1" strokeWidth={2.5} dot={{ r: 2.5 }} />
                      <Line type="monotone" dataKey="forecast" name="Forecast" stroke="#06B6D4" strokeWidth={2.5} strokeDasharray="5 5" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Algorithm Benchmark</th>
                      <th className="py-3 px-4 text-right">MAE</th>
                      <th className="py-3 px-4 text-right">RMSE</th>
                      <th className="py-3 px-4 text-right">MAPE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {forecast.comparison.map((c) => (
                      <tr key={c.algorithm} className={c.algorithm === forecast.algorithm ? 'bg-indigo-500/10' : ''}>
                        <td className="py-2.5 px-4 font-medium">{c.algorithm}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{c.mae.toLocaleString()}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{c.rmse.toLocaleString()}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{c.mapePct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'anomalies' && anomData && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-3 px-4">Metric</th>
                <th className="py-3 px-4">Period & Slice</th>
                <th className="py-3 px-4 text-right">Observed</th>
                <th className="py-3 px-4 text-right">Expected</th>
                <th className="py-3 px-4 text-right">Z-Score</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Diagnostic Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {anomData.anomalies.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 px-4 font-medium">{a.metricName}</td>
                  <td className="py-3 px-4 font-mono">{a.periodLabel} · {a.dimensionSlice}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">${a.observedValue.toLocaleString()}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">${a.expectedValue.toLocaleString()}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{a.zScore}σ</td>
                  <td className={`py-3 px-4 font-semibold ${a.severity === 'Critical' ? 'text-red-500' : 'text-amber-500'}`}>
                    <span className="inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> {a.severity}</span>
                  </td>
                  <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{a.explanation}</td>
                </tr>
              ))}
              {anomData.anomalies.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">No anomalies beyond 1.65σ threshold detected.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'root-cause' && anomData && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={runDeepRootCause} disabled={running} className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2">
              <GitBranch className="w-4 h-4" /> {running ? 'Synthesizing...' : 'Run AI Root-Cause Investigation'}
            </button>
          </div>

          {anomData.rootCauses.map((rc) => (
            <div key={rc.id} className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold">{rc.kpiName} Variance ({rc.periodLabel})</h3>
                <span className="font-mono text-sm font-bold text-red-500">{rc.deltaPct}% vs. Baseline</span>
              </div>

              <div className="space-y-3">
                {rc.contributors.map((c) => (
                  <div key={c.factor} className="p-3 rounded-md border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>{c.factor}</span>
                      <span className="font-mono text-indigo-500">{c.contributionPct}% variance weight</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{c.evidence}</p>
                  </div>
                ))}
              </div>

              {rcSynthesis && (
                <div className="p-4 rounded-md bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 text-xs leading-relaxed">
                  <p className="font-semibold mb-1">AI Investigation Synthesis:</p>
                  <p>{rcSynthesis}</p>
                </div>
              )}

              <p className="text-xs text-amber-500">{rc.correlationDisclaimer}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
