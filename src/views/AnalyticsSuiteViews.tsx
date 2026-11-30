import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, ShieldAlert, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';

type SuiteMode = 'business' | 'sales' | 'financial' | 'customer' | 'marketing' | 'inventory';

export function AnalyticsSuiteViews({ mode }: { mode: SuiteMode }) {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();
  const [regionFilter, setRegionFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [subTab, setSubTab] = useState<'overview' | 'hr' | 'risk'>('overview');
  const [data, setData] = useState<{
    hasData: boolean;
    kpis: Record<string, number> | null;
    monthlySeries: Array<Record<string, unknown>>;
    byRegion: Array<Record<string, unknown>>;
    byCategory: Array<Record<string, unknown>>;
    byChannel: Array<Record<string, unknown>>;
    supplyChain: Array<Record<string, unknown>>;
    hrMetrics: Array<Record<string, unknown>>;
    risksAndOpportunities: Array<{ type: string; category: string; title: string; severity: string; score: number; evidence: string }>;
    customKpis: Array<{ id: string; name: string; category: string; formula: string; target_value: number; unit: string }>;
  } | null>(null);
  const [kpiName, setKpiName] = useState('');
  const [kpiFormula, setKpiFormula] = useState('(revenue - cogs) / revenue');

  const fetchAnalytics = () => {
    if (!activeWorkspace) return;
    const qs = new URLSearchParams({ region: regionFilter, category: categoryFilter }).toString();
    apiRequest<typeof data>(`/api/v1/analytics/${activeWorkspace.id}?${qs}`)
      .then(setData)
      .catch(() => setData(null));
  };

  useEffect(() => {
    fetchAnalytics();
  }, [activeWorkspace?.id, regionFilter, categoryFilter, mode]);

  const handleAddKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !kpiName) return;
    await apiRequest(`/api/v1/kpis/${activeWorkspace.id}`, {
      method: 'POST',
      body: JSON.stringify({ name: kpiName, category: mode, formula: kpiFormula, targetValue: 30, unit: '%' }),
    });
    setKpiName('');
    addToast('Custom KPI Saved', 'Persisted custom KPI definition to database.', 'success');
    fetchAnalytics();
  };

  if (!data?.hasData || !data.kpis) {
    return (
      <div className="p-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] text-center text-sm text-slate-500">
        No active dataset in this workspace. Upload business records in Data Upload to populate {mode} analytics.
      </div>
    );
  }

  const k = data.kpis;
  const titles: Record<SuiteMode, string> = {
    business: 'Business Intelligence & Cross-Department Analytics',
    sales: 'Sales Performance & Channel Velocity',
    financial: 'Financial P&L, Margin & Budget Variance',
    customer: 'Customer Retention, Churn & CLV Intelligence',
    marketing: 'Marketing Attribution, CAC & ROAS Analytics',
    inventory: 'Inventory Turnover & Supply Chain Intelligence',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">{titles[mode]}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Deterministic slice calculations · Filter by region or product line
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141D31] text-xs">
            {['All', 'North America', 'EMEA', 'APAC', 'LATAM'].map((r) => <option key={r} value={r}>Region: {r}</option>)}
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141D31] text-xs">
            {['All', 'Enterprise SaaS', 'Smart Hardware', 'Analytics Add-ons', 'Managed Services'].map((c) => <option key={c} value={c}>Category: {c}</option>)}
          </select>
        </div>
      </div>

      {mode === 'business' && (
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#141D31] border border-slate-200 dark:border-slate-800 w-fit">
          {[
            { id: 'overview', label: 'Cross-Department & Custom KPIs' },
            { id: 'hr', label: 'HR Workforce Intelligence' },
            { id: 'risk', label: 'Risk & Opportunity Matrix' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${subTab === t.id ? 'bg-white dark:bg-[#19243A] shadow-xs' : 'text-slate-500'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* Domain KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {mode === 'sales' && [
          ['Total Revenue', `$${k.totalRevenue.toLocaleString()}`],
          ['Total Orders', k.totalOrders.toLocaleString()],
          ['Average Order Value', `$${k.aov.toLocaleString()}`],
          ['Latest Period Growth', `${k.salesGrowthPct}%`],
        ].map(([l, v]) => <StatBox key={String(l)} label={String(l)} value={String(v)} />)}

        {mode === 'financial' && [
          ['Gross Revenue', `$${k.totalRevenue.toLocaleString()}`],
          ['COGS + OpEx + Mktg', `$${k.totalExpenses.toLocaleString()}`],
          ['Net Profit', `$${k.netProfit.toLocaleString()}`],
          ['Net Profit Margin', `${k.profitMarginPct}%`],
        ].map(([l, v]) => <StatBox key={String(l)} label={String(l)} value={String(v)} />)}

        {mode === 'customer' && [
          ['Active Customers', k.totalCustomers.toLocaleString()],
          ['Retention Rate', `${k.retentionRate}%`],
          ['Estimated CLV', `$${k.clv.toLocaleString()}`],
          ['LTV : CAC Ratio', `${k.cac > 0 ? (k.clv / k.cac).toFixed(1) : 0}x`],
        ].map(([l, v]) => <StatBox key={String(l)} label={String(l)} value={String(v)} />)}

        {mode === 'marketing' && [
          ['Marketing Investment', `$${k.totalMarketing.toLocaleString()}`],
          ['Blended ROAS', `${k.roas}x`],
          ['Customer Acquisition Cost', `$${k.cac.toLocaleString()}`],
          ['Click-to-Order Conv.', `${k.conversionRate}%`],
        ].map(([l, v]) => <StatBox key={String(l)} label={String(l)} value={String(v)} />)}

        {(mode === 'inventory' || mode === 'business') && [
          ['Total Revenue', `$${k.totalRevenue.toLocaleString()}`],
          ['Net Margin', `${k.profitMarginPct}%`],
          ['Inventory Turnover', `${k.inventoryTurnover}x`],
          ['SKUs Tracked', `${data.supplyChain.length || 6} Active`],
        ].map(([l, v]) => <StatBox key={String(l)} label={String(l)} value={String(v)} />)}
      </div>

      {/* Charts & Tables per Mode */}
      {!(mode === 'business' && (subTab === 'hr' || subTab === 'risk')) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
            <h3 className="font-display text-sm font-semibold mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-500" />
              {mode === 'financial' ? 'Revenue vs. Budget & Expenses' : 'Period Performance Trend'}
            </h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                  <Tooltip contentStyle={{ backgroundColor: '#141D31', borderColor: '#334155', borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="revenue" name="Revenue" fill="#6366F1" radius={[4, 4, 0, 0]} />
                  <Line type="monotone" dataKey="budget" name="Budget Target" stroke="#06B6D4" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#F59E0B" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
            <h3 className="font-display text-sm font-semibold mb-4">
              {mode === 'marketing' ? 'Channel ROAS Comparison' : 'Category Revenue & Profit'}
            </h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mode === 'marketing' ? data.byChannel : data.byCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey={mode === 'marketing' ? 'channel' : 'category'} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip contentStyle={{ backgroundColor: '#141D31', borderColor: '#334155', borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey={mode === 'marketing' ? 'roas' : 'revenue'} name={mode === 'marketing' ? 'ROAS (x)' : 'Revenue'} fill="#06B6D4" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Inventory Supply Table */}
      {mode === 'inventory' && data.supplyChain.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Reorder Pt</th>
                <th className="py-3 px-4 text-right">Lead Time</th>
                <th className="py-3 px-4">Inventory Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.supplyChain.map((s, idx) => {
                const stock = Number(s.stock_on_hand || 0);
                const reorder = Number(s.reorder_point || 0);
                const status = stock < reorder ? 'Stockout Risk' : stock > reorder * 3 ? 'Overstocked' : 'Healthy';
                return (
                  <tr key={idx}>
                    <td className="py-2.5 px-4 font-mono">{String(s.sku)}</td>
                    <td className="py-2.5 px-4 font-medium">{String(s.product)}</td>
                    <td className="py-2.5 px-4">{String(s.supplier)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{stock}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{reorder}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{String(s.lead_time_days ?? 'N/A')}d</td>
                    <td className={`py-2.5 px-4 font-medium ${status === 'Stockout Risk' ? 'text-red-500' : status === 'Overstocked' ? 'text-amber-500' : 'text-emerald-500'}`}>
                      {status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* HR Tab */}
      {mode === 'business' && subTab === 'hr' && (
        <div className="space-y-4">
          <div className="p-4 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
            HR Governance Notice: Workforce & attrition intelligence is restricted to aggregate departmental metrics. Individual employment decisions require human review.
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4 text-right">Headcount</th>
                  <th className="py-3 px-4 text-right">Annual Cost</th>
                  <th className="py-3 px-4 text-right">Utilization</th>
                  <th className="py-3 px-4 text-right">Attrition Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.hrMetrics.map((h) => (
                  <tr key={String(h.department)}>
                    <td className="py-3 px-4 font-medium">{String(h.department)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{String(h.headcount)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">${Number(h.annualCostUsd).toLocaleString()}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{String(h.utilizationPct)}%</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{String(h.attritionPct)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Risk & Opportunity Tab */}
      {mode === 'business' && subTab === 'risk' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.risksAndOpportunities.map((ro, i) => (
            <div key={i} className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-indigo-500">{ro.type} · {ro.category}</span>
                <span className="font-mono">{ro.severity}</span>
              </div>
              <h3 className="font-display text-sm font-semibold">{ro.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{ro.evidence}</p>
            </div>
          ))}
        </div>
      )}

      {/* Custom KPI Builder */}
      {mode === 'business' && subTab === 'overview' && (
        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-4">
          <h3 className="font-display text-sm font-semibold">Custom KPI Registry</h3>
          <form onSubmit={handleAddKpi} className="flex flex-wrap gap-3">
            <input required value={kpiName} onChange={(e) => setKpiName(e.target.value)} placeholder="Gross Margin Ratio" className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-xs flex-1 min-w-[180px]" />
            <input required value={kpiFormula} onChange={(e) => setKpiFormula(e.target.value)} placeholder="Formula" className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-xs font-mono flex-1 min-w-[200px]" />
            <button type="submit" className="px-3.5 py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add KPI
            </button>
          </form>
          {data.customKpis.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {data.customKpis.map((ck) => (
                <div key={ck.id} className="p-3 rounded border border-slate-200 dark:border-slate-800 text-xs">
                  <p className="font-semibold">{ck.name}</p>
                  <p className="font-mono text-slate-500 mt-1">{ck.formula}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className="font-display text-2xl font-bold mt-1.5 tabular-nums">{value}</p>
    </div>
  );
}
