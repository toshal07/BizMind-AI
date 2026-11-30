import React, { useEffect, useState } from 'react';
import { Bookmark, Download, MessageSquareCode, Play, ShieldCheck } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';

interface QueryResult {
  id: string;
  question: string;
  sourceDataset: string;
  sql: string;
  valid: boolean;
  validationReason?: string;
  explanation: string;
  rows: Record<string, unknown>[];
  columns: string[];
  chartConfig: { chartType: string; xKey: string; yKey: string };
  modelMeta?: { provider?: string; model?: string; routingReason?: string; tokens?: number; costUsd?: number; injectionDetected?: boolean };
}

interface ModelOption {
  modelId: string;
  displayName: string;
  providerSlug: string;
  providerConfigured: boolean;
}

const SUGGESTED_QUESTIONS = [
  'Which region generated the highest total revenue and net profit?',
  'Compare monthly revenue and operating expenses across the last 6 periods.',
  'Which product category has the highest average order value?',
  'Show total marketing spend and conversions by channel.',
];

export function AskBizMindView() {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();
  const [question, setQuestion] = useState(SUGGESTED_QUESTIONS[0]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [history, setHistory] = useState<Array<{ id: string; question: string; generated_sql: string; validation_status: string; is_saved: number; created_at: string }>>([]);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('auto');

  const loadHistory = () => {
    if (!activeWorkspace) return;
    apiRequest<{ history: typeof history }>(`/api/v1/queries/${activeWorkspace.id}`)
      .then((res) => setHistory(res.history || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
    if (!activeWorkspace) return;
    apiRequest<{ models: ModelOption[] }>(`/api/v1/models/${activeWorkspace.id}`)
      .then((res) => setModels(res.models || []))
      .catch(() => {});
  }, [activeWorkspace?.id]);

  const handleAsk = async (qText?: string) => {
    const q = (qText ?? question).trim();
    if (!activeWorkspace || !q) return;
    setQuestion(q);
    setLoading(true);
    try {
      const chosen = selectedModel !== 'auto' ? models.find((m) => m.modelId === selectedModel) : undefined;
      const res = await apiRequest<QueryResult>(`/api/v1/queries/${activeWorkspace.id}/ask`, {
        method: 'POST',
        body: JSON.stringify({
          question: q,
          preferredModel: chosen?.modelId,
          preferredProvider: chosen?.providerSlug,
        }),
      });
      setResult(res);
      loadHistory();
      if (!res.valid) {
        addToast('SQL Validator Blocked Query', res.validationReason || 'Unsafe SQL rejected', 'warning');
      }
    } catch (err) {
      addToast('Query Failed', err instanceof Error ? err.message : 'Unable to execute query', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!activeWorkspace || !result) return;
    await apiRequest(`/api/v1/queries/${activeWorkspace.id}/${result.id}/save`, { method: 'POST' });
    addToast('Query Saved', 'Added to workspace saved queries.', 'success');
    loadHistory();
  };

  const handleExportCsv = () => {
    if (!result || result.rows.length === 0) return;
    const cols = result.columns;
    const lines = [
      cols.join(','),
      ...result.rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? '')).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bizmind_query_${result.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const numericYKey = result?.columns.find((c) => typeof result.rows[0]?.[c] === 'number') || result?.chartConfig.yKey || '';
  const xKey = result?.chartConfig.xKey || result?.columns[0] || '';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Ask BizMind — Conversational NL-to-SQL</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Compiles natural-language questions into read-only SELECT queries validated against your workspace dataset schema.
        </p>
      </div>

      {/* Prompt Input Card */}
      <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-3">
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((sq) => (
            <button
              key={sq}
              onClick={() => handleAsk(sq)}
              className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-indigo-500 text-xs text-slate-600 dark:text-slate-300 transition-colors"
            >
              {sq}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about revenue, expenses, regions, customers, or inventory..."
            className="flex-1 px-4 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <select
            aria-label="Model selection mode"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="px-3 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-xs font-mono"
          >
            <option value="auto">Auto (Backend Selects Optimal)</option>
            {models.map((m) => (
              <option key={m.modelId} value={m.modelId}>
                {m.displayName} ({m.providerSlug})
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            {loading ? 'Compiling SQL...' : 'Run Query'}
          </button>
        </form>
      </div>

      {/* Result Output */}
      {result && (
        <div className="space-y-4">
          <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <ShieldCheck className={`w-4 h-4 ${result.valid ? 'text-emerald-500' : 'text-red-500'}`} />
                <span className="font-semibold">{result.valid ? 'Read-Only SQL Validated' : 'Blocked by SQL Guard'}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500">Source: {result.sourceDataset}</span>
                {result.modelMeta?.model && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-indigo-400">{result.modelMeta.model}</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={handleSave} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs flex items-center gap-1">
                  <Bookmark className="w-3.5 h-3.5" /> Save
                </button>
                <button onClick={handleExportCsv} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200">{result.explanation}</p>
            {result.modelMeta?.routingReason && (
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Routing: {result.modelMeta.routingReason}
              </p>
            )}

            <pre className="p-3 rounded-md bg-slate-900 text-cyan-300 text-xs font-mono overflow-x-auto">
              {result.sql}
            </pre>

            {result.validationReason && (
              <p className="text-xs text-red-500">{result.validationReason}</p>
            )}
          </div>

          {result.valid && result.rows.length > 0 && numericYKey && xKey && (
            <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
              <h3 className="font-display text-sm font-semibold mb-4">Generated Visualization</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  {result.chartConfig.chartType === 'line' ? (
                    <LineChart data={result.rows}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                      <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#141D31', borderColor: '#334155', borderRadius: 8, fontSize: 12 }} />
                      <Line type="monotone" dataKey={numericYKey} stroke="#6366F1" strokeWidth={2} />
                    </LineChart>
                  ) : (
                    <BarChart data={result.rows}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                      <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#141D31', borderColor: '#334155', borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey={numericYKey} fill="#6366F1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {result.rows.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>{result.columns.map((c) => <th key={c} className="py-2.5 px-3 font-mono">{c}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.rows.slice(0, 50).map((r, i) => (
                    <tr key={i}>
                      {result.columns.map((c) => (
                        <td key={c} className="py-2 px-3 font-mono tabular-nums">
                          {typeof r[c] === 'number' ? Number(r[c]).toLocaleString() : String(r[c] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Query History */}
      <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
        <h3 className="font-display text-sm font-semibold mb-3 flex items-center gap-2">
          <MessageSquareCode className="w-4 h-4 text-indigo-500" /> Query History & Saved Queries
        </h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {history.map((h) => (
            <div key={h.id} className="py-2.5 flex items-center justify-between gap-4">
              <button onClick={() => handleAsk(h.question)} className="text-left hover:text-indigo-500 font-medium">
                {h.question}
              </button>
              <div className="text-slate-400 font-mono shrink-0">
                {h.is_saved ? 'Saved · ' : ''}{h.validation_status}
              </div>
            </div>
          ))}
          {history.length === 0 && <p className="py-4 text-slate-500">No queries executed yet.</p>}
        </div>
      </div>
    </div>
  );
}
