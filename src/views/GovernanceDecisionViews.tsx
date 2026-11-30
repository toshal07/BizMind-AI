import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Plug,
  Printer,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { ViewId } from '../types/bizmind';

export type GovernanceViewMode =
  | 'decisions'
  | 'reports'
  | 'scheduled-reports'
  | 'alerts'
  | 'integrations'
  | 'team'
  | 'roles'
  | 'usage'
  | 'audit'
  | 'org-settings'
  | 'profile'
  | 'help';

interface DecisionRecord {
  id: string;
  title: string;
  action_plan: string;
  owner_email: string;
  deadline: string;
  estimated_cost_usd: number;
  expected_roi_pct: number;
  status: string;
  actual_outcome_notes: string | null;
  actual_roi_pct: number | null;
  approved_by: string | null;
  created_at: string;
}

interface RecommendationRecord {
  id: string;
  category: string;
  title: string;
  problem: string;
  proposed_action: string;
  estimated_cost_usd: number;
  priority: string;
  confidence: number;
  approval_status: string;
}

export function GovernanceDecisionViews({
  mode,
  onNavigate,
}: {
  mode: GovernanceViewMode;
  onNavigate: (v: ViewId) => void;
}) {
  const { activeWorkspace, activeOrganization, user, refreshProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();

  // Decisions
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationRecord[]>([]);
  const [decTitle, setDecTitle] = useState('Rebalance West Region Safety Stock');
  const [decPlan, setDecPlan] = useState('Shift 18% inventory allocation to top-velocity SKUs before Q4 peak.');
  const [decCost, setDecCost] = useState(42000);
  const [decRoi, setDecRoi] = useState(19.5);
  const [decIdemKey, setDecIdemKey] = useState('');

  // Reports
  const [reports, setReports] = useState<Array<{ id: string; title: string; report_type: string; period_label: string; summary: string; content_json: string; created_at: string }>>([]);
  const [schedules, setSchedules] = useState<Array<{ id: string; name: string; report_type: string; cadence: string; recipients: string; format: string; next_run_at: string }>>([]);
  const [repTitle, setRepTitle] = useState('Q4 Executive Board Briefing');
  const [repType, setRepType] = useState('Executive');
  const [schedName, setSchedName] = useState('Weekly CFO Margin Digest');
  const [schedRecipients, setSchedRecipients] = useState('finance@bizmind.ai');

  // Governance & Logs
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; severity: string; is_read: number; created_at: string }>>([]);
  const [integrations, setIntegrations] = useState<Array<{ id: string; name: string; category: string; endpoint_or_account: string; status: string; last_tested_at: string }>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; actor_email: string; action: string; entity_type: string; status: string; details_json: string; created_at: string }>>([]);
  const [securityEvents, setSecurityEvents] = useState<Array<{ id: string; event_type: string; severity: string; blocked: number; details: string; created_at: string }>>([]);
  const [intName, setIntName] = useState('Snowflake Warehouse Sync');
  const [intCategory, setIntCategory] = useState('Data Warehouse');
  const [intEndpoint, setIntEndpoint] = useState('https://warehouse.company.internal/api');

  // Team
  const [members, setMembers] = useState<Array<{ id: string; email: string; name: string; role: string; status: string }>>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('Analyst');

  // Usage & Budget
  const [budgetInfo, setBudgetInfo] = useState<{ monthlyLimitUsd: number; currentMonthSpendUsd: number; remainingUsd: number } | null>(null);
  const [usageHistory, setUsageHistory] = useState<Array<{ id: string; provider_slug: string; model_id: string; task_type: string; input_tokens: number; output_tokens: number; estimated_cost_usd: number; latency_ms: number; status: string; created_at: string }>>([]);
  const [newBudgetCap, setNewBudgetCap] = useState(50);
  const [newMaxDecision, setNewMaxDecision] = useState(250000);

  // Org & Profile settings
  const [orgName, setOrgName] = useState(activeOrganization?.name || '');
  const [orgIndustry, setOrgIndustry] = useState(activeOrganization?.industry || 'Retail');
  const [orgCurrency, setOrgCurrency] = useState(activeOrganization?.currency || 'USD');
  const [profName, setProfName] = useState(user?.name || '');
  const [profTitle, setProfTitle] = useState(user?.title || '');

  // OpenAPI explorer
  const [openApiSpec, setOpenApiSpec] = useState<unknown>(null);

  const loadData = async () => {
    if (!activeWorkspace) return;
    if (mode === 'decisions') {
      const res = await apiRequest<{ decisions: DecisionRecord[]; recommendations: RecommendationRecord[] }>(
        `/api/v1/decisions/${activeWorkspace.id}`
      );
      setDecisions(res.decisions || []);
      setRecommendations(res.recommendations || []);
    } else if (mode === 'reports' || mode === 'scheduled-reports') {
      const res = await apiRequest<{ reports: typeof reports; schedules: typeof schedules }>(
        `/api/v1/reports/${activeWorkspace.id}`
      );
      setReports(res.reports || []);
      setSchedules(res.schedules || []);
    } else if (mode === 'alerts' || mode === 'integrations' || mode === 'audit') {
      const res = await apiRequest<{
        notifications: typeof notifications;
        integrations: typeof integrations;
        auditLogs: typeof auditLogs;
        securityEvents: typeof securityEvents;
      }>(`/api/v1/governance/${activeWorkspace.id}`);
      setNotifications(res.notifications || []);
      setIntegrations(res.integrations || []);
      setAuditLogs(res.auditLogs || []);
      setSecurityEvents(res.securityEvents || []);
    } else if (mode === 'team') {
      const res = await apiRequest<{ members: typeof members }>(`/api/v1/team/${activeWorkspace.id}`);
      setMembers(res.members || []);
    } else if (mode === 'usage') {
      const res = await apiRequest<{ budget: typeof budgetInfo; usageHistory: typeof usageHistory }>(
        `/api/v1/models/${activeWorkspace.id}`
      );
      setBudgetInfo(res.budget);
      setUsageHistory(res.usageHistory || []);
      if (res.budget) setNewBudgetCap(res.budget.monthlyLimitUsd);
      setNewMaxDecision(activeWorkspace.max_decision_amount_usd);
    } else if (mode === 'help') {
      const spec = await apiRequest('/api/v1/openapi.json');
      setOpenApiSpec(spec);
    }
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, [activeWorkspace?.id, mode]);

  const submitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace) return;
    try {
      await apiRequest(`/api/v1/decisions/${activeWorkspace.id}`, {
        method: 'POST',
        body: JSON.stringify({
          title: decTitle,
          actionPlan: decPlan,
          estimatedCostUsd: decCost,
          expectedRoiPct: decRoi,
          idempotencyKey: decIdemKey || undefined,
        }),
      });
      addToast('Decision Approved', 'Passed deterministic business rules & logged to database.', 'success');
      loadData();
    } catch (err) {
      addToast('Rule Engine Blocked', err instanceof Error ? err.message : 'Policy rejected', 'warning');
    }
  };

  const approveRec = async (rec: RecommendationRecord) => {
    if (!activeWorkspace) return;
    try {
      await apiRequest(`/api/v1/decisions/${activeWorkspace.id}`, {
        method: 'POST',
        body: JSON.stringify({
          recommendationId: rec.id,
          title: rec.title,
          actionPlan: rec.proposed_action,
          estimatedCostUsd: rec.estimated_cost_usd,
          expectedRoiPct: 16,
          idempotencyKey: `idem_rec_${rec.id}`,
        }),
      });
      addToast('Recommendation Approved', 'Committed to decisions ledger.', 'success');
      loadData();
    } catch (err) {
      addToast('Rule Rejected', err instanceof Error ? err.message : 'Blocked', 'warning');
    }
  };

  const rejectRec = async (recId: string) => {
    if (!activeWorkspace) return;
    await apiRequest(`/api/v1/recommendations/${activeWorkspace.id}/${recId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Deferred by executive reviewer' }),
    });
    addToast('Recommendation Rejected', 'Audit log updated.', 'info');
    loadData();
  };

  const updateDecisionOutcome = async (decisionId: string) => {
    if (!activeWorkspace) return;
    await apiRequest(`/api/v1/decisions/${activeWorkspace.id}/${decisionId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'Executed',
        actualRoiPct: 17.8,
        actualOutcomeNotes: 'Verified post-execution margin uplift in Q4 ledger.',
      }),
    });
    addToast('Outcome Recorded', 'Decision marked Executed with actual ROI.', 'success');
    loadData();
  };

  const exportReportXlsx = (r: { title: string; summary: string; content_json: string }) => {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(r.content_json);
    } catch {
      parsed = {};
    }
    const wb = XLSX.utils.book_new();
    const summarySheet = XLSX.utils.json_to_sheet([{ Title: r.title, Summary: r.summary }]);
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Executive Summary');
    if (Array.isArray(parsed.byRegion)) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(parsed.byRegion), 'Regional Breakdown');
    }
    if (Array.isArray(parsed.decisions)) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(parsed.decisions), 'Governed Decisions');
    }
    XLSX.writeFile(wb, `${r.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.xlsx`);
  };

  const exportReportCsv = (r: { title: string; summary: string; period_label: string }) => {
    const csv = `Title,Period,Summary\n"${r.title}","${r.period_label}","${r.summary.replace(/"/g, '""')}"\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${r.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (mode === 'decisions') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold">Business Decision Approval & Rule Engine</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Human-in-the-loop governance enforced by deterministic backend policy rules (max spend cap ${activeWorkspace?.max_decision_amount_usd.toLocaleString()}, RBAC role check, idempotency protection).
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={submitDecision}
            className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-400" />
              Submit & Validate Business Decision
            </h2>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Decision Title</label>
              <input
                value={decTitle}
                onChange={(e) => setDecTitle(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Action Plan</label>
              <textarea
                value={decPlan}
                onChange={(e) => setDecPlan(e.target.value)}
                rows={2}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] p-2.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Estimated Cost ($)</label>
                <input
                  type="number"
                  value={decCost}
                  onChange={(e) => setDecCost(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Expected ROI (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={decRoi}
                  onChange={(e) => setDecRoi(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Optional Idempotency Key (tests duplicate guard)</label>
              <input
                value={decIdemKey}
                onChange={(e) => setDecIdemKey(e.target.value)}
                placeholder="Auto-generated if blank"
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                Validate & Approve
              </button>
              <button
                type="button"
                onClick={() => setDecCost(780000)}
                className="px-3 py-2 rounded-md border border-amber-500/40 text-amber-500 text-xs"
              >
                Test Policy Limit ($780k)
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
              <h2 className="text-sm font-semibold">Pending AI Recommendations</h2>
              {recommendations.filter((r) => r.approval_status === 'Pending Review').length === 0 ? (
                <p className="text-xs text-slate-500">All queued recommendations have been reviewed.</p>
              ) : (
                recommendations
                  .filter((r) => r.approval_status === 'Pending Review')
                  .map((r) => (
                    <div key={r.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141D31] flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 max-w-lg">
                        <p className="text-xs font-semibold">{r.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {r.proposed_action} · Est. ${Number(r.estimated_cost_usd).toLocaleString()} · Confidence {Math.round(r.confidence * 100)}%
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => approveRec(r)}
                          className="px-3 py-1.5 rounded bg-emerald-600 text-white text-xs font-semibold"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => rejectRec(r.id)}
                          className="px-3 py-1.5 rounded border border-red-500/40 text-red-500 text-xs"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
              <h2 className="text-sm font-semibold">Governed Decisions & Outcome Tracking</h2>
              <div className="space-y-2.5">
                {decisions.map((d) => (
                  <div key={d.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141D31] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-semibold">{d.title}</p>
                      <p className="text-slate-500 dark:text-slate-400">
                        Cost: <span className="font-mono tabular-nums">${Number(d.estimated_cost_usd).toLocaleString()}</span> · Target ROI: <span className="font-mono tabular-nums">{d.expected_roi_pct}%</span> · Approved by {d.approved_by || d.owner_email}
                      </p>
                      {d.actual_outcome_notes && (
                        <p className="text-emerald-500 text-[11px]">
                          Outcome ({d.actual_roi_pct}% ROI): {d.actual_outcome_notes}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-emerald-500">{d.status}</span>
                      {d.status !== 'Executed' && (
                        <button
                          onClick={() => updateDecisionOutcome(d.id)}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px]"
                        >
                          Mark Executed
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'reports' || mode === 'scheduled-reports') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">
              {mode === 'reports' ? 'Executive Reports & Multi-Format Export' : 'Scheduled Report Automation'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Deterministic KPI briefings compiled from verified workspace SQL data with CSV, XLSX, and printable PDF output.
            </p>
          </div>
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>

        {mode === 'reports' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3 h-fit">
              <h2 className="text-sm font-semibold">Generate New Briefing</h2>
              <input
                value={repTitle}
                onChange={(e) => setRepTitle(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs"
              />
              <select
                value={repType}
                onChange={(e) => setRepType(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs"
              >
                <option value="Executive">Executive Board Summary</option>
                <option value="Financial">Financial P&L Briefing</option>
                <option value="Risk">Risk & Anomaly Audit</option>
              </select>
              <button
                onClick={async () => {
                  if (!activeWorkspace) return;
                  await apiRequest(`/api/v1/reports/${activeWorkspace.id}/generate`, {
                    method: 'POST',
                    body: JSON.stringify({ title: repTitle, reportType: repType }),
                  });
                  addToast('Report Generated', 'Compiled from verified workspace metrics.', 'success');
                  loadData();
                }}
                className="w-full py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold"
              >
                Generate Report
              </button>
            </div>
            <div className="lg:col-span-8 space-y-3">
              {reports.map((r) => (
                <div key={r.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 max-w-xl">
                    <p className="text-sm font-semibold">{r.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {r.report_type} · {r.period_label} · {r.summary}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => exportReportXlsx(r)}
                      className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs flex items-center gap-1"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                      XLSX
                    </button>
                    <button
                      onClick={() => exportReportCsv(r)}
                      className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5 text-indigo-400" />
                      CSV
                    </button>
                  </div>
                </div>
              ))}
              {reports.length === 0 && (
                <p className="text-xs text-slate-500 p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
                  No generated reports yet. Click Generate Report to compile current workspace KPIs.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
              <h2 className="text-sm font-semibold">Create Recurring Schedule</h2>
              <input
                value={schedName}
                onChange={(e) => setSchedName(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs"
              />
              <input
                value={schedRecipients}
                onChange={(e) => setSchedRecipients(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs"
              />
              <button
                onClick={async () => {
                  if (!activeWorkspace) return;
                  await apiRequest(`/api/v1/reports/${activeWorkspace.id}/schedule`, {
                    method: 'POST',
                    body: JSON.stringify({
                      name: schedName,
                      reportType: 'Executive',
                      cadence: 'Weekly',
                      recipients: schedRecipients,
                      format: 'XLSX',
                    }),
                  });
                  addToast('Schedule Created', 'Automated briefing registered.', 'success');
                  loadData();
                }}
                className="w-full py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold"
              >
                Save Schedule
              </button>
            </div>
            <div className="lg:col-span-7 space-y-3">
              {schedules.map((s) => (
                <div key={s.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold">{s.name}</p>
                    <p className="text-slate-500">{s.cadence} · {s.format} · {s.recipients}</p>
                  </div>
                  <span className="font-mono text-emerald-500">Next: {s.next_run_at}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'alerts') {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-bold">Business Alerts & Notifications</h1>
        <div className="space-y-3">
          {notifications.map((n) => (
            <div key={n.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-500" />
                  {n.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{n.message}</p>
              </div>
              <button
                onClick={async () => {
                  if (!activeWorkspace) return;
                  await apiRequest(`/api/v1/notifications/${activeWorkspace.id}/${n.id}/read`, { method: 'POST' });
                  loadData();
                }}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs shrink-0"
              >
                {n.is_read ? 'Acknowledged' : 'Mark Read'}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'integrations') {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-bold">Enterprise Integrations</h1>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
            <h2 className="text-sm font-semibold">Add Connector</h2>
            <input value={intName} onChange={(e) => setIntName(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs" />
            <select value={intCategory} onChange={(e) => setIntCategory(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs">
              <option>Data Warehouse</option>
              <option>CRM</option>
              <option>ERP</option>
              <option>Webhook</option>
            </select>
            <input value={intEndpoint} onChange={(e) => setIntEndpoint(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs font-mono" />
            <button
              onClick={async () => {
                if (!activeWorkspace) return;
                await apiRequest(`/api/v1/integrations/${activeWorkspace.id}`, {
                  method: 'POST',
                  body: JSON.stringify({ name: intName, category: intCategory, endpointOrAccount: intEndpoint }),
                });
                addToast('Connector Configured', `${intName} added to workspace.`, 'success');
                loadData();
              }}
              className="w-full py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold"
            >
              Register Connector
            </button>
          </div>
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {integrations.map((i) => (
              <div key={i.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold flex items-center gap-2"><Plug className="w-3.5 h-3.5 text-indigo-400" />{i.name}</p>
                  <span className="text-xs text-emerald-500 font-medium">{i.status}</span>
                </div>
                <p className="text-xs text-slate-500">{i.category}</p>
                <p className="text-[11px] font-mono text-slate-400 truncate">{i.endpoint_or_account}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'team' || mode === 'roles') {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-bold">
          {mode === 'team' ? 'Team Management' : 'Roles & Permissions Matrix (RBAC)'}
        </h1>
        {mode === 'team' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3 h-fit">
              <h2 className="text-sm font-semibold">Invite Workspace Member</h2>
              <input placeholder="colleague@company.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs" />
              <input placeholder="Full Name" value={inviteName} onChange={(e) => setInviteName(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs" />
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs">
                <option value="Admin">Admin</option>
                <option value="Analyst">Analyst</option>
                <option value="Approver">Approver</option>
                <option value="Viewer">Viewer</option>
              </select>
              <button
                onClick={async () => {
                  if (!activeWorkspace || !inviteEmail) return;
                  await apiRequest(`/api/v1/team/${activeWorkspace.id}/invite`, {
                    method: 'POST',
                    body: JSON.stringify({ email: inviteEmail, name: inviteName, role: inviteRole }),
                  });
                  addToast('Member Invited', `${inviteEmail} added as ${inviteRole}.`, 'success');
                  setInviteEmail('');
                  setInviteName('');
                  loadData();
                }}
                className="w-full py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold"
              >
                Add Member
              </button>
            </div>
            <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="p-3.5">Member</th>
                    <th className="p-3.5">Email</th>
                    <th className="p-3.5">Role</th>
                    <th className="p-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td className="p-3.5 font-semibold">{m.name}</td>
                      <td className="p-3.5 font-mono">{m.email}</td>
                      <td className="p-3.5">
                        <select
                          value={m.role}
                          onChange={async (e) => {
                            if (!activeWorkspace) return;
                            await apiRequest(`/api/v1/team/${activeWorkspace.id}/member/${m.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ role: e.target.value }),
                            });
                            loadData();
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-2 py-1 text-xs"
                        >
                          <option value="Admin">Admin</option>
                          <option value="Analyst">Analyst</option>
                          <option value="Approver">Approver</option>
                          <option value="Viewer">Viewer</option>
                        </select>
                      </td>
                      <td className="p-3.5 text-emerald-500">{m.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="p-3.5">Capability / Endpoint Guard</th>
                  <th className="p-3.5">Admin</th>
                  <th className="p-3.5">Approver</th>
                  <th className="p-3.5">Analyst</th>
                  <th className="p-3.5">Viewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {[
                  ['View Dashboards & Analytics', true, true, true, true],
                  ['Upload & Clean Datasets', true, false, true, false],
                  ['Run AI Queries, Forecasts & Agents', true, false, true, false],
                  ['Approve / Reject Business Decisions', true, true, false, false],
                  ['Manage AI Budget Caps & Team RBAC', true, false, false, false],
                ].map(([cap, a, ap, an, v], idx) => (
                  <tr key={idx}>
                    <td className="p-3.5 font-medium">{cap as string}</td>
                    {[a, ap, an, v].map((allowed, cIdx) => (
                      <td key={cIdx} className="p-3.5">
                        {allowed ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-slate-400" />}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'usage') {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-bold">AI Usage, Token Metering & Budget Controls</h1>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3 h-fit">
            <h2 className="text-sm font-semibold flex items-center gap-2"><Coins className="w-4 h-4 text-indigo-400" />Cost & Policy Guardrails</h2>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Monthly AI Spend Limit ($ USD)</label>
              <input type="number" step="0.5" value={newBudgetCap} onChange={(e) => setNewBudgetCap(Number(e.target.value))} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Max Single Decision Cost Cap ($ USD)</label>
              <input type="number" value={newMaxDecision} onChange={(e) => setNewMaxDecision(Number(e.target.value))} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs font-mono" />
            </div>
            <button
              onClick={async () => {
                if (!activeWorkspace) return;
                await apiRequest(`/api/v1/usage/${activeWorkspace.id}/budget`, {
                  method: 'PATCH',
                  body: JSON.stringify({ monthlyAiBudgetUsd: newBudgetCap, maxDecisionAmountUsd: newMaxDecision }),
                });
                addToast('Budget Guardrails Updated', 'Server-side cap saved.', 'success');
                refreshProfile();
                loadData();
              }}
              className="w-full py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold"
            >
              Update Guardrails
            </button>
          </div>
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="p-3">Provider / Model</th>
                  <th className="p-3">Task</th>
                  <th className="p-3 text-right">Tokens (In/Out)</th>
                  <th className="p-3 text-right">Cost</th>
                  <th className="p-3 text-right">Latency</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {usageHistory.map((u) => (
                  <tr key={u.id}>
                    <td className="p-3 font-mono">{u.provider_slug} / {u.model_id}</td>
                    <td className="p-3">{u.task_type}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{u.input_tokens} / {u.output_tokens}</td>
                    <td className="p-3 text-right font-mono tabular-nums">${Number(u.estimated_cost_usd).toFixed(5)}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{u.latency_ms} ms</td>
                    <td className="p-3 text-emerald-500">{u.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'audit') {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-bold">Audit Logs & Security Telemetry</h1>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-amber-500" />Security & Prompt Injection Events</h2>
            <div className="space-y-2.5 max-h-[440px] overflow-y-auto">
              {securityEvents.map((s) => (
                <div key={s.id} className="p-3 rounded-lg bg-slate-50 dark:bg-[#141D31] border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-amber-500">{s.event_type}</span>
                    <span>{s.blocked ? 'Blocked / Isolated' : 'Logged'}</span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">{s.details}</p>
                </div>
              ))}
              {securityEvents.length === 0 && <p className="text-xs text-slate-500">Zero security anomalies recorded.</p>}
            </div>
          </div>
          <div className="lg:col-span-7 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
            <h2 className="text-sm font-semibold">Immutable Workspace Audit Trail</h2>
            <div className="space-y-2 max-h-[440px] overflow-y-auto">
              {auditLogs.map((a) => (
                <div key={a.id} className="p-3 rounded-lg bg-slate-50 dark:bg-[#141D31] border border-slate-200 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono font-semibold">{a.action}</p>
                    <p className="text-slate-500">{a.actor_email} · {a.entity_type}</p>
                  </div>
                  <span className="text-slate-400 font-mono text-[11px]">{a.created_at}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'org-settings' || mode === 'profile') {
    return (
      <div className="max-w-xl space-y-6">
        <h1 className="font-display text-2xl font-bold">
          {mode === 'org-settings' ? 'Organization Settings' : 'User Profile & Preferences'}
        </h1>
        {mode === 'org-settings' ? (
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Organization Name</label>
              <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Industry</label>
                <input value={orgIndustry} onChange={(e) => setOrgIndustry(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Reporting Currency</label>
                <input value={orgCurrency} onChange={(e) => setOrgCurrency(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs" />
              </div>
            </div>
            <button
              onClick={async () => {
                if (!activeOrganization) return;
                await apiRequest(`/api/v1/organizations/${activeOrganization.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ name: orgName, industry: orgIndustry, currency: orgCurrency }),
                });
                await refreshProfile();
                addToast('Organization Saved', 'Tenant profile updated.', 'success');
              }}
              className="px-4 py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold"
            >
              Save Organization
            </button>
          </div>
        ) : (
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold">{user?.email}</p>
                <p className="text-xs text-slate-500">Role: {user?.role}</p>
              </div>
              <button onClick={toggleTheme} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">
                Theme: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Display Name</label>
              <input value={profName} onChange={(e) => setProfName(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Executive Title</label>
              <input value={profTitle} onChange={(e) => setProfTitle(e.target.value)} className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] px-3 py-2 text-xs" />
            </div>
            <button
              onClick={async () => {
                await apiRequest('/api/v1/auth/profile', {
                  method: 'PATCH',
                  body: JSON.stringify({ name: profName, title: profTitle }),
                });
                await refreshProfile();
                addToast('Profile Saved', 'Account profile updated.', 'success');
              }}
              className="px-4 py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold"
            >
              Update Profile
            </button>
          </div>
        )}
      </div>
    );
  }

  // mode === 'help'
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Architecture, OpenAPI Explorer & CA4 Documentation</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Interactive API specification, 13-stage end-to-end architecture diagram, and ByteXL Nimbus / Docker deployment checklist.
          </p>
        </div>
        <button
          onClick={() => onNavigate('verification-center')}
          className="px-3.5 py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold"
        >
          Open CA4 10-Scenario Suite
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2"><BookOpen className="w-4 h-4 text-indigo-400" />13-Stage End-to-End Traceable Pipeline</h2>
          <pre className="text-[11px] font-mono p-3 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 overflow-x-auto leading-relaxed">
{`1. USER INPUT           -> Natural-language / CSV / XLSX / JSON / PDF
2. PREPROCESSING        -> Injection guard (<untrusted_data>), PII redaction
3. MODEL SELECTION      -> Server router (Gemini / Groq / OpenRouter / CF / Ollama)
4. PROMPT ENGINEERING   -> Versioned system + boundary templates
5. LLM PROCESSING       -> Server-side gateway with token/budget metering
6. STRUCTURED OUTPUT    -> Strict JSON contract extraction
7. SCHEMA VALIDATION    -> Zod validation + bounded retries
8. MULTI-MODEL VERIFY   -> Independent second-model cross-check
9. BUSINESS RULES       -> Spend cap ($250k), RBAC, idempotency checks
10. AUTHORIZATION       -> HMAC Bearer session + workspace membership RBAC
11. DATABASE / ACTION   -> ACID relational write (SQLite / PostgreSQL DDL)
12. AUDIT LOG           -> Immutable audit_logs + security_events
13. FRONTEND CONFIRM    -> Toast, status update & CA4 evidence badge`}
          </pre>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101729] space-y-3">
          <h2 className="text-sm font-semibold">Live OpenAPI 3.1 Specification (/api/v1/openapi.json)</h2>
          <pre className="text-[11px] font-mono p-3 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 overflow-x-auto max-h-72">
            {openApiSpec ? JSON.stringify(openApiSpec, null, 2) : 'Loading OpenAPI spec...'}
          </pre>
        </div>
      </div>
    </div>
  );
}
