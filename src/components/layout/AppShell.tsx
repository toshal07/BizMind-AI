import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Boxes,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Command,
  Cpu,
  Database,
  DollarSign,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Layers,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  MessageSquareCode,
  Moon,
  Network,
  PlayCircle,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  TrendingUp,
  Upload,
  UserCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { apiRequest } from '../../lib/api';
import { ALL_WORKSPACE_PAGES, type ViewId } from '../../types/bizmind';

interface AppShellProps {
  currentView: ViewId;
  onNavigate: (view: ViewId) => void;
  children: React.ReactNode;
}

const GROUP_ORDER = [
  'Command Center',
  'Data Hub',
  'Analytics Suite',
  'AI Intelligence',
  'Multi-Model & Agents',
  'Governance & Ops',
];

function getViewIcon(id: ViewId) {
  const cls = 'w-4 h-4 shrink-0';
  switch (id) {
    case 'executive-dashboard': return <LayoutDashboard className={cls} />;
    case 'workspace-selector': return <Layers className={cls} />;
    case 'organization-setup': return <Settings className={cls} />;
    case 'onboarding': return <Sparkles className={cls} />;
    case 'data-management': return <Database className={cls} />;
    case 'data-upload': return <Upload className={cls} />;
    case 'data-preview': return <FileSpreadsheet className={cls} />;
    case 'data-quality': return <ShieldCheck className={cls} />;
    case 'business-analytics': return <BarChart3 className={cls} />;
    case 'sales-analytics': return <TrendingUp className={cls} />;
    case 'financial-analytics': return <DollarSign className={cls} />;
    case 'customer-analytics': return <Users className={cls} />;
    case 'marketing-analytics': return <Activity className={cls} />;
    case 'inventory-analytics': return <Boxes className={cls} />;
    case 'ask-bizmind': return <MessageSquareCode className={cls} />;
    case 'forecasting': return <TrendingUp className={cls} />;
    case 'anomaly-detection': return <AlertTriangle className={cls} />;
    case 'root-cause': return <GitBranch className={cls} />;
    case 'recommendations': return <Lightbulb className={cls} />;
    case 'what-if-simulator': return <Sliders className={cls} />;
    case 'ai-model-control': return <Cpu className={cls} />;
    case 'model-comparison': return <Layers className={cls} />;
    case 'agent-center': return <Bot className={cls} />;
    case 'agent-config': return <Settings className={cls} />;
    case 'workflow-builder': return <Workflow className={cls} />;
    case 'workflow-monitor': return <PlayCircle className={cls} />;
    case 'verification-center': return <ShieldAlert className={cls} />;
    case 'decision-approval': return <CheckSquare className={cls} />;
    case 'reports': return <FileText className={cls} />;
    case 'scheduled-reports': return <FileText className={cls} />;
    case 'business-alerts': return <Bell className={cls} />;
    case 'integrations': return <Network className={cls} />;
    case 'team-management': return <Users className={cls} />;
    case 'roles-permissions': return <UserCheck className={cls} />;
    case 'ai-usage-costs': return <DollarSign className={cls} />;
    case 'audit-logs': return <ShieldCheck className={cls} />;
    case 'org-settings': return <Settings className={cls} />;
    case 'user-profile': return <Users className={cls} />;
    case 'help-docs': return <BookOpen className={cls} />;
    default: return <LayoutDashboard className={cls} />;
  }
}

export function AppShell({ currentView, onNavigate, children }: AppShellProps) {
  const { user, workspaces, activeWorkspace, activeOrganization, selectWorkspace, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; severity: string; is_read: number; link_view?: ViewId }>>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!activeWorkspace) return;
    apiRequest<{ notifications: typeof notifications }>(`/api/v1/governance/${activeWorkspace.id}`)
      .then((res) => setNotifications(res.notifications || []))
      .catch(() => {});
  }, [activeWorkspace?.id, currentView]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const filteredPages = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return ALL_WORKSPACE_PAGES;
    return ALL_WORKSPACE_PAGES.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.group.toLowerCase().includes(q) ||
        (p.keywords && p.keywords.toLowerCase().includes(q))
    );
  }, [cmdQuery]);

  const activePage = ALL_WORKSPACE_PAGES.find((p) => p.id === currentView);

  const toggleGroup = (g: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [g]: !prev[g] }));
  };

  const markNotifRead = async (id: string, link?: ViewId) => {
    if (!activeWorkspace) return;
    await apiRequest(`/api/v1/notifications/${activeWorkspace.id}/${id}/read`, { method: 'POST' }).catch(() => {});
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    setNotifOpen(false);
    if (link) onNavigate(link);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#101729] border-r border-slate-200 dark:border-slate-800/80 select-none">
      {/* Brand Row */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 shrink-0">
        <button
          onClick={() => onNavigate('executive-dashboard')}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <div className="w-7 h-7 rounded-md bg-indigo-600 flex items-center justify-center text-white font-display font-bold text-sm shrink-0">
            B
          </div>
          {!sidebarCollapsed && (
            <span className="font-display font-semibold text-base tracking-tight text-slate-900 dark:text-slate-50 truncate">
              BizMind AI
            </span>
          )}
        </button>
        <button
          onClick={() => setSidebarCollapsed((c) => !c)}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:flex p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#19243A] transition-colors"
        >
          {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
        {GROUP_ORDER.map((group) => {
          const items = ALL_WORKSPACE_PAGES.filter((p) => p.group === group);
          const isCollapsed = collapsedGroups[group];
          return (
            <div key={group}>
              {!sidebarCollapsed && (
                <button
                  onClick={() => toggleGroup(group)}
                  className="w-full flex items-center justify-between px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <span className="truncate">{group}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                  />
                </button>
              )}
              {(!isCollapsed || sidebarCollapsed) && (
                <div className="mt-1 space-y-0.5">
                  {items.map((item) => {
                    const active = currentView === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          onNavigate(item.id);
                          setMobileMenuOpen(false);
                        }}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400 font-medium'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#19243A] hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {getViewIcon(item.id)}
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* User Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 shrink-0">
        <div className="flex items-center gap-2.5">
          <img
            src="/src/assets/images/avatar_executive_profile_1796019285191.jpg"
            alt={user?.name || 'User avatar'}
            referrerPolicy="no-referrer"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
            className="w-8 h-8 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                {user?.name || 'Analyst'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {activeWorkspace?.user_role || user?.role} · {user?.email}
              </p>
            </div>
          )}
          {!sidebarCollapsed && (
            <button
              onClick={logout}
              title="Sign out"
              className="p-1.5 rounded-md text-slate-500 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-[#19243A]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1020] text-slate-900 dark:text-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-150 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 lg:px-6 flex items-center justify-between gap-4 bg-white/95 dark:bg-[#101729]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800/80 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#19243A]"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
              <span className="hidden sm:inline truncate max-w-[140px]">
                {activeOrganization?.name || 'Organization'}
              </span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <select
                aria-label="Active workspace"
                value={activeWorkspace?.id || ''}
                onChange={(e) => selectWorkspace(e.target.value)}
                className="bg-slate-100 dark:bg-[#19243A] border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 max-w-[230px] truncate focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.is_demo ? `[Demo] ${ws.name}` : ws.name}
                  </option>
                ))}
              </select>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {activePage?.label || currentView}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setCmdOpen(true)}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141D31] text-xs text-slate-500 dark:text-slate-400 hover:border-indigo-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search views</span>
              <span className="font-mono text-[11px] text-slate-400 flex items-center gap-0.5">
                <Command className="w-3 h-3" />K
              </span>
            </button>

            <button
              onClick={() => onNavigate('ask-bizmind')}
              className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <MessageSquareCode className="w-3.5 h-3.5" />
              <span>Ask BizMind</span>
            </button>

            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#19243A]"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-mono flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141D31] shadow-xl z-40 p-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold">Alerts & Notifications</span>
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('business-alerts');
                      }}
                      className="text-xs text-indigo-500 hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-xs text-slate-500 text-center">No active alerts.</p>
                    ) : (
                      notifications.slice(0, 6).map((n) => (
                        <button
                          key={n.id}
                          onClick={() => markNotifRead(n.id, n.link_view)}
                          className="w-full text-left py-2.5 px-1 hover:bg-slate-50 dark:hover:bg-[#19243A] rounded transition-colors"
                        >
                          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{n.title}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#19243A]"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Explicit Demo Workspace Banner */}
        {activeWorkspace?.is_demo === 1 && (
          <div className="px-4 lg:px-6 py-2 bg-amber-500/10 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300 no-print">
            <div>
              <span className="font-semibold">Sample Demo Workspace Active</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Figures shown below come from seeded sample datasets for evaluation. Switch to a Live Workspace to upload private company data.</span>
            </div>
            <button
              onClick={() => onNavigate('workspace-selector')}
              className="font-medium underline hover:no-underline whitespace-nowrap"
            >
              Switch Workspace
            </button>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Command Palette Modal */}
      {cmdOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141D31] shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to any of BizMind AI's modules, analytics, or CA4 tools..."
                className="flex-1 bg-transparent text-sm focus:outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
              <button
                onClick={() => setCmdOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
              {filteredPages.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    onNavigate(p.id);
                    setCmdOpen(false);
                    setCmdQuery('');
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-md text-left hover:bg-slate-100 dark:hover:bg-[#19243A] transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    {getViewIcon(p.id)}
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{p.label}</span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{p.group}</span>
                </button>
              ))}
              {filteredPages.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">No matching modules found.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
