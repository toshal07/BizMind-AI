import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  Database,
  Info,
  Upload,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { ViewId } from '../types/bizmind';

interface AnalyticsPayload {
  hasData: boolean;
  isDemo: boolean;
  datasets: Array<{ id: string; name: string; rowCount: number; qualityScore: number }>;
  kpis: {
    totalRevenue: number;
    totalExpenses: number;
    netProfit: number;
    profitMarginPct: number;
    salesGrowthPct: number;
    totalCustomers: number;
    totalOrders: number;
    aov: number;
    inventoryTurnover: number;
  } | null;
  monthlySeries: Array<{ period: string; revenue: number; expenses: number; profit: number; budget: number }>;
  byRegion: Array<{ region: string; revenue: number; profit: number; orders: number }>;
  risksAndOpportunities: Array<{ type: string; category: string; title: string; severity: string; score: number; evidence: string }>;
}

export function ExecutiveDashboardView({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { activeWorkspace } = useAuth();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [anomalies, setAnomalies] = useState<Array<{ id: string; metricName: string; periodLabel: string; severity: string; explanation: string }>>([]);
  const [recommendations, setRecommendations] = useState<Array<{ id: string; title: string; priority: string; approval_status: string; expected_impact: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError('');
    Promise.all([
      apiRequest<AnalyticsPayload>(`/api/v1/analytics/${activeWorkspace.id}`),
      apiRequest<{ anomalies: typeof anomalies }>(`/api/v1/anomalies/${activeWorkspace.id}`),
      apiRequest<{ recommendations: typeof recommendations }>(`/api/v1/decisions/${activeWorkspace.id}`),
    ])
      .then(([ana, anom, dec]) => {
        setData(ana);
        setAnomalies(anom.anomalies || []);
        setRecommendations(dec.recommendations || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, [activeWorkspace?.id]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 rounded-lg bg-slate-200 dark:bg-[#141D31]" />
          ))}
        </div>
        <div className="h-72 rounded-lg bg-slate-200 dark:bg-[#141D31]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-lg border border-red-500/30 bg-red-500/10 text-sm text-red-500">
        {error}
      </div>
    );
  }

  if (!data?.hasData || !data.kpis) {
    return (
      <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] text-center max-w-2xl mx-auto my-12 space-y-4">
        <Database className="w-10 h-10 text-indigo-500 mx-auto" />
        <h2 className="font-display text-xl font-bold">This Live Workspace has no datasets yet</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          BizMind AI never displays fabricated metrics in live workspaces. Upload a CSV, Excel, JSON, or PDF business file to generate verified KPIs, forecasts, and AI recommendations—or switch to the labeled Demo Workspace to evaluate sample data.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => onNavigate('data-upload')}
            className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2"
          >
            <Upload className="w-4 h-4" /> Upload First Dataset
          </button>
          <button
            onClick={() => onNavigate('workspace-selector')}
            className="px-4 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#19243A]"
          >
            Switch to Demo Workspace
          </button>
        </div>
      </div>
    );
  }

  const k = data.kpis;
  const kpiCards: Array<{
    title: string;
    value: string;
    delta: string;
    positive: boolean;
    tooltip: string;
    targetView: ViewId;
  }> = [
    {
      title: 'Total Revenue',
      value: `$${k.totalRevenue.toLocaleString()}`,
      delta: `${k.salesGrowthPct >= 0 ? '+' : ''}${k.salesGrowthPct}% vs prior period`,
      positive: k.salesGrowthPct >= 0,
      tooltip: 'Sum of verified gross revenue across active periods and regions.',
      targetView: 'sales-analytics',
    },
    {
      title: 'Total Expenses',
      value: `$${k.totalExpenses.toLocaleString()}`,
      delta: `${((k.totalExpenses / Math.max(1, k.totalRevenue)) * 100).toFixed(1)}% of revenue`,
      positive: k.totalExpenses < k.totalRevenue * 0.75,
      tooltip: 'COGS + Marketing Spend + Operating Expenses computed deterministically.',
      targetView: 'financial-analytics',
    },
    {
      title: 'Net Profit',
      value: `$${k.netProfit.toLocaleString()}`,
      delta: `${k.profitMarginPct}% operating margin`,
      positive: k.netProfit > 0,
      tooltip: 'Revenue minus total COGS, marketing, and operating expenses.',
      targetView: 'financial-analytics',
    },
    {
      title: 'Profit Margin',
      value: `${k.profitMarginPct}%`,
      delta: 'Target threshold: 25.0%',
      positive: k.profitMarginPct >= 25,
      tooltip: 'Net Profit divided by Total Revenue.',
      targetView: 'financial-analytics',
    },
    {
      title: 'Sales Growth',
      value: `${k.salesGrowthPct >= 0 ? '+' : ''}${k.salesGrowthPct}%`,
      delta: 'Latest period MoM change',
      positive: k.salesGrowthPct >= 0,
      tooltip: 'Month-over-month revenue percentage change between the latest two periods.',
      targetView: 'sales-analytics',
    },
    {
      title: 'Total Customers',
      value: k.totalCustomers.toLocaleString(),
      delta: `${k.totalOrders.toLocaleString()} total orders`,
      positive: true,
      tooltip: 'Sum of acquired new and repeat active customers.',
      targetView: 'customer-analytics',
    },
    {
      title: 'Average Order Value',
      value: `$${k.aov.toLocaleString()}`,
      delta: 'Across all channels',
      positive: k.aov > 300,
      tooltip: 'Total Revenue divided by Total Orders.',
      targetView: 'sales-analytics',
    },
    {
      title: 'Inventory Turnover',
      value: `${k.inventoryTurnover}x`,
      delta: 'COGS-to-inventory ratio',
      positive: k.inventoryTurnover >= 2,
      tooltip: 'Annualized stock velocity indicator across warehouse SKUs.',
      targetView: 'inventory-analytics',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Executive Dashboard</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {data.datasets.length} active dataset(s) · Deterministic backend KPI calculations · Updated live
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate('ask-bizmind')}
            className="px-3.5 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141D31] text-xs font-medium hover:border-indigo-500 transition-colors"
          >
            Query with Natural Language
          </button>
          <button
            onClick={() => onNavigate('workflow-monitor')}
            className="px-3.5 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
          >
            Run Multi-Agent Briefing
          </button>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <button
            key={card.title}
            onClick={() => onNavigate(card.targetView)}
            className="text-left p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] hover:border-indigo-500/60 transition-colors group"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{card.title}</span>
              <span title={card.tooltip} className="text-slate-400 hover:text-slate-200">
                <Info className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="font-display text-2xl font-bold mt-2 tabular-nums text-slate-900 dark:text-slate-50">
              {card.value}
            </p>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className={`flex items-center gap-1 font-medium ${card.positive ? 'text-emerald-500' : 'text-amber-500'}`}>
                {card.positive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                {card.delta}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          </button>
        ))}
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold">Revenue vs. Budget & Net Profit Trend</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Monthly time-series aggregated from workspace ledger</p>
            </div>
            <button onClick={() => onNavigate('forecasting')} className="text-xs text-indigo-500 hover:underline">
              Open Forecasting →
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlySeries}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#141D31', borderColor: '#334155', borderRadius: 8, fontSize: 12 }}
                  formatter={(v) => [`$${Number(v ?? 0).toLocaleString()}`, undefined]}
                />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#6366F1" fill="url(#revGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="profit" name="Net Profit" stroke="#06B6D4" fill="url(#profGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold">Regional Revenue</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Performance across territories</p>
            </div>
            <button onClick={() => onNavigate('sales-analytics')} className="text-xs text-indigo-500 hover:underline">
              Details →
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byRegion} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#94A3B8' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                <YAxis type="category" dataKey="region" tick={{ fontSize: 11, fill: '#94A3B8' }} width={92} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#141D31', borderColor: '#334155', borderRadius: 8, fontSize: 12 }}
                  formatter={(v) => [`$${Number(v ?? 0).toLocaleString()}`, undefined]}
                />
                <Bar dataKey="revenue" name="Revenue" fill="#6366F1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Governance & Diagnostics Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold">Statistical Anomalies Flagged</h3>
            <button onClick={() => onNavigate('anomaly-detection')} className="text-xs text-indigo-500 hover:underline">
              Investigate all
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {anomalies.slice(0, 4).map((a) => (
              <div key={a.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${a.severity === 'Critical' ? 'text-red-500' : 'text-amber-500'}`} />
                  <div>
                    <p className="text-xs font-medium">{a.metricName} · {a.periodLabel}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{a.explanation}</p>
                  </div>
                </div>
                <span className="text-xs font-mono text-slate-400 shrink-0">{a.severity}</span>
              </div>
            ))}
            {anomalies.length === 0 && (
              <p className="py-4 text-xs text-slate-500">No statistical outliers detected in current slice.</p>
            )}
          </div>
        </div>

        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold">Recommendations & Decision Queue</h3>
            <button onClick={() => onNavigate('decision-approval')} className="text-xs text-indigo-500 hover:underline">
              Approval Center
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recommendations.slice(0, 4).map((rec) => (
              <div key={rec.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${rec.approval_status === 'Approved' ? 'text-emerald-500' : 'text-indigo-500'}`} />
                  <div>
                    <p className="text-xs font-medium">{rec.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{rec.expected_impact}</p>
                  </div>
                </div>
                <span className="text-xs text-slate-400 shrink-0">{rec.approval_status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
