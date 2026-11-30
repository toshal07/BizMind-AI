import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './components/layout/AppShell';
import type { ViewId } from './types/bizmind';

import { LandingView } from './views/LandingView';
import {
  ForgotPasswordView,
  LoginView,
  OnboardingView,
  OrganizationSetupView,
  RegisterView,
  WorkspaceSelectorView,
} from './views/AuthViews';
import { ExecutiveDashboardView } from './views/ExecutiveDashboardView';
import { DataHubViews } from './views/DataHubViews';
import { AnalyticsSuiteViews } from './views/AnalyticsSuiteViews';
import { AskBizMindView } from './views/AskBizMindView';
import { PredictiveViews } from './views/PredictiveViews';
import { StrategySimulatorViews } from './views/StrategySimulatorViews';
import { AiLabViews } from './views/AiLabViews';
import { MultiAgentViews } from './views/MultiAgentViews';
import { GovernanceDecisionViews } from './views/GovernanceDecisionViews';

function BizMindRouter() {
  const { user } = useAuth();
  const [view, setView] = useState<ViewId>('landing');

  // Public / pre-shell auth routes
  if (!user) {
    if (view === 'login') {
      return <LoginView onNavigate={setView} />;
    }
    if (view === 'register') {
      return <RegisterView onNavigate={setView} />;
    }
    if (view === 'forgot-password') {
      return <ForgotPasswordView onNavigate={setView} />;
    }
    return <LandingView onNavigate={setView} />;
  }

  if (view === 'landing') {
    return <LandingView onNavigate={setView} />;
  }

  const renderWorkspaceView = () => {
    switch (view) {
      case 'onboarding':
        return <OnboardingView onNavigate={setView} />;
      case 'organization-setup':
        return <OrganizationSetupView onNavigate={setView} />;
      case 'workspace-selector':
        return <WorkspaceSelectorView onNavigate={setView} />;
      case 'executive-dashboard':
        return <ExecutiveDashboardView onNavigate={setView} />;

      // Data Hub
      case 'data-management':
        return <DataHubViews mode="management" onNavigate={setView} />;
      case 'data-upload':
        return <DataHubViews mode="upload" onNavigate={setView} />;
      case 'data-preview':
        return <DataHubViews mode="preview" onNavigate={setView} />;
      case 'data-quality':
        return <DataHubViews mode="quality" onNavigate={setView} />;

      // Analytics Suite
      case 'business-analytics':
        return <AnalyticsSuiteViews mode="business" />;
      case 'sales-analytics':
        return <AnalyticsSuiteViews mode="sales" />;
      case 'financial-analytics':
        return <AnalyticsSuiteViews mode="financial" />;
      case 'customer-analytics':
        return <AnalyticsSuiteViews mode="customer" />;
      case 'marketing-analytics':
        return <AnalyticsSuiteViews mode="marketing" />;
      case 'inventory-analytics':
        return <AnalyticsSuiteViews mode="inventory" />;

      // Ask BizMind & Predictive
      case 'ask-bizmind':
        return <AskBizMindView />;
      case 'forecasting':
        return <PredictiveViews mode="forecasting" />;
      case 'anomaly-detection':
        return <PredictiveViews mode="anomalies" />;
      case 'root-cause':
        return <PredictiveViews mode="root-cause" />;

      // Strategy & Simulator
      case 'recommendations':
        return <StrategySimulatorViews mode="recommendations" onNavigate={setView} />;
      case 'what-if-simulator':
        return <StrategySimulatorViews mode="simulator" onNavigate={setView} />;

      // AI Model Control & Comparison
      case 'ai-model-control':
        return <AiLabViews mode="control" onNavigate={setView} />;
      case 'model-comparison':
        return <AiLabViews mode="comparison" onNavigate={setView} />;

      // Multi-Agent & CA4 Suite
      case 'agent-center':
        return <MultiAgentViews mode="center" onNavigate={setView} />;
      case 'agent-config':
        return <MultiAgentViews mode="config" onNavigate={setView} />;
      case 'workflow-builder':
        return <MultiAgentViews mode="builder" onNavigate={setView} />;
      case 'workflow-monitor':
        return <MultiAgentViews mode="monitor" onNavigate={setView} />;
      case 'verification-center':
        return <MultiAgentViews mode="verification" onNavigate={setView} />;

      // Governance & Operations
      case 'decision-approval':
        return <GovernanceDecisionViews mode="decisions" onNavigate={setView} />;
      case 'reports':
        return <GovernanceDecisionViews mode="reports" onNavigate={setView} />;
      case 'scheduled-reports':
        return <GovernanceDecisionViews mode="scheduled-reports" onNavigate={setView} />;
      case 'business-alerts':
        return <GovernanceDecisionViews mode="alerts" onNavigate={setView} />;
      case 'integrations':
        return <GovernanceDecisionViews mode="integrations" onNavigate={setView} />;
      case 'team-management':
        return <GovernanceDecisionViews mode="team" onNavigate={setView} />;
      case 'roles-permissions':
        return <GovernanceDecisionViews mode="roles" onNavigate={setView} />;
      case 'ai-usage-costs':
        return <GovernanceDecisionViews mode="usage" onNavigate={setView} />;
      case 'audit-logs':
        return <GovernanceDecisionViews mode="audit" onNavigate={setView} />;
      case 'org-settings':
        return <GovernanceDecisionViews mode="org-settings" onNavigate={setView} />;
      case 'user-profile':
        return <GovernanceDecisionViews mode="profile" onNavigate={setView} />;
      case 'help-docs':
        return <GovernanceDecisionViews mode="help" onNavigate={setView} />;

      default:
        return <ExecutiveDashboardView onNavigate={setView} />;
    }
  };

  return (
    <AppShell currentView={view} onNavigate={setView}>
      {renderWorkspaceView()}
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BizMindRouter />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
