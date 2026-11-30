import React from 'react';
import { ArrowRight, CheckCircle2, Cpu, Database, GitMerge, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { ViewId } from '../types/bizmind';

interface LandingViewProps {
  onNavigate: (view: ViewId) => void;
}

export function LandingView({ onNavigate }: LandingViewProps) {
  const { loginDemo, loading } = useAuth();
  const { addToast } = useToast();

  const handleLaunchDemo = async () => {
    try {
      await loginDemo();
      addToast('Demo Workspace Ready', 'Signed in to Apex Retail & Ops Demo Workspace.', 'success');
      onNavigate('executive-dashboard');
    } catch (err) {
      addToast('Sign-in failed', err instanceof Error ? err.message : 'Unable to initialize demo.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1020] text-slate-900 dark:text-[#F8FAFC]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#101729]/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
            BizMind AI
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#capabilities" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">Capabilities</a>
            <a href="#pipeline" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">Architecture</a>
            <a href="#verification" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">Verification</a>
            <button onClick={() => onNavigate('login')} className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">Sign In</button>
          </nav>

          <div className="shrink-0">
            <button
              onClick={handleLaunchDemo}
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {loading ? 'Launching...' : 'Launch Demo Workspace'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section id="top" className="max-w-[1280px] mx-auto px-6 py-14 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <span>Enterprise Decision Intelligence</span>
                <span aria-hidden="true">·</span>
                <span>Multi-Model AI Gateway</span>
                <span aria-hidden="true">·</span>
                <span>Deterministic Rule Verification</span>
              </div>

              <h1 className="font-display text-4xl lg:text-[52px] font-bold tracking-tight leading-[1.08] text-balance">
                Turn raw operational data into verified executive decisions.
              </h1>

              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                BizMind AI unifies deterministic financial analytics, machine-learning forecasting, read-only natural language SQL, 14 specialized AI agents, and human-approved decision workflows in a single audited SaaS platform.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                onClick={handleLaunchDemo}
                disabled={loading}
                className="px-6 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>Open Interactive Demo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onNavigate('register')}
                className="px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-[#19243A] text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Create Live Workspace
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 relative">
              <img
                src="/src/assets/images/hero_bizmind_intelligence_1796019285190.jpg"
                alt="BizMind AI executive strategy command room"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-6">
                <div className="text-white space-y-1">
                  <p className="text-xs font-mono text-cyan-300">20 Integrated Modules · 5 LLM Providers · 14 Orchestrated Agents</p>
                  <p className="text-sm font-medium text-slate-100">
                    Every AI proposal is schema-validated, cross-checked by an independent model, and gated by deterministic business rules before database execution.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-Column Proof Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-12 pt-8 border-t border-slate-200 dark:border-slate-800">
          {[
            { label: 'Integrated Modules', value: '20 Suites', sub: 'Data, BI, ML, Agents & Governance' },
            { label: 'AI Model Gateway', value: '5 Providers', sub: 'Gemini, Groq, OpenRouter, CF, Ollama' },
            { label: 'Forecasting Engine', value: '4 Algorithms', sub: 'OLS, Holt-Winters, RF, XGBoost' },
            { label: 'Verification Rigor', value: '10 CA4 Tasks', sub: 'Injection, Budget & Rule Safeguards' },
          ].map((stat) => (
            <div key={stat.label} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
              <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
              <p className="font-display text-2xl font-bold mt-1 tabular-nums">{stat.value}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{stat.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="capabilities" className="max-w-[1280px] mx-auto px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl mb-8">
          <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">01. Core Intelligence Architecture</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Built to eliminate unverified AI outputs by pairing deterministic Python/TypeScript math with multi-model consensus and strict tenant isolation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: <Database className="w-5 h-5 text-indigo-500" />,
              title: 'Data Hub & Quality Engine',
              body: 'Upload CSV, Excel, JSON, or PDF files. Infer schemas, score data quality, apply deterministic cleaning, and roll back versions.',
            },
            {
              icon: <Cpu className="w-5 h-5 text-cyan-500" />,
              title: 'Multi-Model AI Lab',
              body: 'Route automatically by complexity and budget or benchmark Gemini, Groq, OpenRouter, Cloudflare, and Ollama side-by-side.',
            },
            {
              icon: <GitMerge className="w-5 h-5 text-emerald-500" />,
              title: '14-Agent Orchestration',
              body: 'Stream live sequential and conditional workflows from Financial Analyst and Root Cause agents to Strategy and Verification.',
            },
            {
              icon: <ShieldCheck className="w-5 h-5 text-amber-500" />,
              title: 'Decision Governance',
              body: 'Validate every AI proposal against spending caps, RBAC roles, and duplicate prevention before committing to the database.',
            },
          ].map((card) => (
            <div key={card.title} className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-3">
              {card.icon}
              <h3 className="font-display text-base font-semibold">{card.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{card.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Traceable Pipeline Section */}
      <section id="pipeline" className="max-w-[1280px] mx-auto px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <h2 className="font-display text-2xl font-bold tracking-tight mb-6">02. End-to-End Traceable Decision Pipeline</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            '01. Input & PII Guard',
            '02. Model & Budget Router',
            '03. Versioned Prompts',
            '04. Zod Schema Validation',
            '05. Cross-Model Verification',
            '06. Rule Gate & Audit Log',
          ].map((step) => (
            <div key={step} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{step}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Verification Callout */}
      <section id="verification" className="max-w-[1280px] mx-auto px-6 py-12 border-t border-slate-200 dark:border-slate-800">
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display text-2xl font-bold">03. Built-In 10-Scenario Reliability & CA4 Verification Suite</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Test incomplete inputs, contradictory data, hallucination guards, malformed JSON retries, prompt injection isolation, model disagreement, provider fallback, long-context chunking, budget limits, and deterministic rule rejections live inside the workspace.
            </p>
          </div>
          <button
            onClick={handleLaunchDemo}
            className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Inspect Live Suite
          </button>
        </div>
      </section>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>BizMind AI · Multi-Model Business Intelligence & Decision Automation Platform</span>
          <div className="flex items-center gap-4">
            <button onClick={() => onNavigate('login')} className="hover:text-slate-900 dark:hover:text-white">Sign In</button>
            <button onClick={() => onNavigate('register')} className="hover:text-slate-900 dark:hover:text-white">Register</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
