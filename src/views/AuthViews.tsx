import React, { useState } from 'react';
import { ArrowLeft, Building2, CheckCircle2, Layers, Shield, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { ViewId } from '../types/bizmind';

export function LoginView({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { login, loginDemo, loading } = useAuth();
  const { addToast } = useToast();
  const [email, setEmail] = useState('toshalmahajan11@gmail.com');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await login(email, password);
      addToast('Signed in', 'Welcome back to BizMind AI.', 'success');
      onNavigate('executive-dashboard');
    } catch (err) {
      addToast('Sign in failed', err instanceof Error ? err.message : 'Invalid credentials', 'error');
    }
  };

  const handleDemo = async () => {
    try {
      await loginDemo();
      addToast('Demo Workspace Loaded', 'Exploring Apex Retail & Ops Demo Workspace.', 'info');
      onNavigate('executive-dashboard');
    } catch (err) {
      addToast('Failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-[#0B1020]">
      <div className="w-full max-w-md space-y-6 p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
        <div className="flex items-center justify-between">
          <button onClick={() => onNavigate('landing')} className="text-xs text-slate-500 hover:text-indigo-500 flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Home
          </button>
          <span className="font-display font-bold text-sm">BizMind AI</span>
        </div>

        <div>
          <h1 className="font-display text-2xl font-bold">Sign in to your workspace</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Access your organization analytics, AI agents, and governed decisions.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <button
            onClick={handleDemo}
            disabled={loading}
            className="w-full py-2.5 rounded-md border border-indigo-500/40 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-500 dark:text-indigo-300 text-xs font-semibold transition-colors"
          >
            Explore Seeded Demo Workspace (One-Click Access)
          </button>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <button onClick={() => onNavigate('register')} className="hover:text-indigo-400">Create account</button>
            <button onClick={() => onNavigate('forgot-password')} className="hover:text-indigo-400">Forgot password?</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterView({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { register, loading } = useAuth();
  const { addToast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [industry, setIndustry] = useState('Retail and E-Commerce');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await register({ name, email, password, organizationName, industry });
      addToast('Account Created', 'Your organization and clean Live Workspace are ready.', 'success');
      onNavigate('onboarding');
    } catch (err) {
      addToast('Registration failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-[#0B1020]">
      <div className="w-full max-w-md space-y-5 p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
        <button onClick={() => onNavigate('login')} className="text-xs text-slate-500 hover:text-indigo-500 flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </button>

        <div>
          <h1 className="font-display text-2xl font-bold">Create your BizMind AI organization</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Provisions a dedicated live workspace and analyst access to the demo sandbox.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Work Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password (min 6 characters)</label>
            <input type="password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Organization Name</label>
            <input required value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} placeholder="Acme Holdings" className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Primary Industry</label>
            <select value={industry} onChange={(e) => setIndustry(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm">
              {[
                'Retail and E-Commerce',
                'Finance and Accounting',
                'Startups and SMEs',
                'Marketing',
                'Human Resources',
                'Manufacturing',
                'Logistics and Supply Chain',
                'Operations Management',
              ].map((ind) => <option key={ind} value={ind}>{ind}</option>)}
            </select>
          </div>
          <button type="submit" disabled={loading} className="w-full py-2.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold">
            {loading ? 'Provisioning...' : 'Create Workspace'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ForgotPasswordView({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { addToast } = useToast();
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email, newPassword }),
      });
      setMsg(res.message);
      addToast('Password Recovery', res.message, 'success');
    } catch (err) {
      addToast('Error', err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-[#0B1020]">
      <div className="w-full max-w-md space-y-5 p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
        <button onClick={() => onNavigate('login')} className="text-xs text-slate-500 hover:text-indigo-500 flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </button>
        <h1 className="font-display text-2xl font-bold">Reset workspace password</h1>
        <form onSubmit={handleReset} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Account Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">New Password (optional local reset)</label>
            <input type="password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold">
            Submit Recovery Request
          </button>
        </form>
        {msg && <p className="text-xs text-emerald-500">{msg}</p>}
      </div>
    </div>
  );
}

export function OnboardingView({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { activeWorkspace } = useAuth();
  const steps = [
    { title: '1. Upload or Connect Business Data', desc: 'Ingest CSV, XLSX, JSON, or PDF files in Data Upload with automatic schema inference.', view: 'data-upload' as ViewId },
    { title: '2. Audit & Clean Data Quality', desc: 'Inspect missing values, duplicates, and date formats with deterministic cleaning & rollback.', view: 'data-quality' as ViewId },
    { title: '3. Query & Forecast', desc: 'Ask questions in plain English via Ask BizMind or evaluate ML forecasts across 4 algorithms.', view: 'ask-bizmind' as ViewId },
    { title: '4. Run Multi-Agent & CA4 Verification', desc: 'Execute the 14-agent pipeline and verify decisions in the Decision Approval Center.', view: 'verification-center' as ViewId },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Welcome to BizMind AI</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Active workspace: <span className="font-medium text-slate-900 dark:text-slate-100">{activeWorkspace?.name}</span>
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {steps.map((s) => (
          <div key={s.title} className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-indigo-500 mb-2">
                <Sparkles className="w-4 h-4" />
                <span className="text-xs font-semibold">Guided Step</span>
              </div>
              <h3 className="font-display text-base font-semibold">{s.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{s.desc}</p>
            </div>
            <button onClick={() => onNavigate(s.view)} className="self-start px-3.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium">
              Open Module
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OrganizationSetupView({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { refreshProfile } = useAuth();
  const { addToast } = useToast();
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('Retail and E-Commerce');
  const [size, setSize] = useState('Mid-Market (100-500)');
  const [currency, setCurrency] = useState('USD');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/organizations', {
        method: 'POST',
        body: JSON.stringify({ name, industry, size, currency }),
      });
      await refreshProfile();
      addToast('Organization Provisioned', `${name} and its workspace are now active.`, 'success');
      onNavigate('workspace-selector');
    } catch (err) {
      addToast('Failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Organization Setup</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Create a new multi-tenant organization boundary with isolated workspaces and budgets.</p>
      </div>
      <form onSubmit={handleCreate} className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-4">
        <div>
          <label className="block text-xs font-medium mb-1">Organization Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Northstar Logistics Group" className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Industry Vertical</label>
            <select value={industry} onChange={(e) => setIndustry(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm">
              {['Retail and E-Commerce', 'Finance and Accounting', 'Manufacturing', 'Logistics and Supply Chain', 'Marketing', 'Human Resources', 'Startups and SMEs'].map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Reporting Currency</label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm">
              {['USD', 'EUR', 'GBP', 'INR', 'SGD'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Company Scale</label>
          <select value={size} onChange={(e) => setSize(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm">
            {['Startup (1-50)', 'Mid-Market (100-500)', 'Enterprise (500+)'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <button type="submit" className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2">
          <Building2 className="w-4 h-4" /> Provision Organization
        </button>
      </form>
    </div>
  );
}

export function WorkspaceSelectorView({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { workspaces, activeWorkspace, activeOrganization, selectWorkspace, refreshProfile } = useAuth();
  const { addToast } = useToast();
  const [newName, setNewName] = useState('');
  const [newIndustry, setNewIndustry] = useState('Operations Management');

  const handleCreateWs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrganization) return;
    try {
      const res = await apiRequest<{ id: string }>('/api/v1/workspaces', {
        method: 'POST',
        body: JSON.stringify({ organizationId: activeOrganization.id, name: newName, industry: newIndustry }),
      });
      await refreshProfile();
      selectWorkspace(res.id);
      setNewName('');
      addToast('Workspace Created', 'Switched to your new clean live workspace.', 'success');
    } catch (err) {
      addToast('Failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Workspace Selector</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Switch between the seeded Demo Workspace and clean Live Workspaces for private datasets.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {workspaces.map((ws) => {
          const isActive = ws.id === activeWorkspace?.id;
          return (
            <div
              key={ws.id}
              className={`p-5 rounded-lg border bg-white dark:bg-[#141D31] flex flex-col justify-between gap-4 ${
                isActive ? 'border-indigo-500' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    {ws.is_demo ? <Layers className="w-3.5 h-3.5 text-amber-500" /> : <Shield className="w-3.5 h-3.5 text-emerald-500" />}
                    {ws.is_demo ? 'Demo Workspace' : 'Live Workspace'}
                  </span>
                  <span>Role: {ws.user_role}</span>
                </div>
                <h3 className="font-display text-base font-semibold">{ws.name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{ws.description || ws.industry}</p>
                <p className="text-[11px] font-mono text-slate-400 mt-3 tabular-nums">
                  AI Budget: ${ws.monthly_ai_budget_usd}/mo · Decision Cap: ${ws.max_decision_amount_usd.toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => {
                  selectWorkspace(ws.id);
                  addToast('Workspace Switched', `Active: ${ws.name}`, 'info');
                  onNavigate('executive-dashboard');
                }}
                className={`w-full py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  isActive
                    ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
              >
                {isActive && <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{isActive ? 'Active Workspace' : 'Open Workspace'}</span>
              </button>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleCreateWs} className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] max-w-xl space-y-3">
        <h2 className="font-display text-sm font-semibold">Create New Live Workspace</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Q4 Supply Chain Audit" className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
          <input value={newIndustry} onChange={(e) => setNewIndustry(e.target.value)} placeholder="Industry" className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
        </div>
        <button type="submit" className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold">
          Create Clean Workspace
        </button>
      </form>
    </div>
  );
}
