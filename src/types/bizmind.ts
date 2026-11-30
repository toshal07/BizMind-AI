export type ViewId =
  | 'landing'
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'onboarding'
  | 'organization-setup'
  | 'workspace-selector'
  | 'executive-dashboard'
  | 'data-management'
  | 'data-upload'
  | 'data-preview'
  | 'data-quality'
  | 'business-analytics'
  | 'sales-analytics'
  | 'financial-analytics'
  | 'customer-analytics'
  | 'marketing-analytics'
  | 'inventory-analytics'
  | 'ask-bizmind'
  | 'forecasting'
  | 'anomaly-detection'
  | 'root-cause'
  | 'recommendations'
  | 'what-if-simulator'
  | 'ai-model-control'
  | 'model-comparison'
  | 'agent-center'
  | 'agent-config'
  | 'workflow-builder'
  | 'workflow-monitor'
  | 'verification-center'
  | 'decision-approval'
  | 'reports'
  | 'scheduled-reports'
  | 'business-alerts'
  | 'integrations'
  | 'team-management'
  | 'roles-permissions'
  | 'ai-usage-costs'
  | 'audit-logs'
  | 'org-settings'
  | 'user-profile'
  | 'help-docs';

export interface NavItemDef {
  id: ViewId;
  label: string;
  group: string;
  keywords?: string;
}

export const ALL_WORKSPACE_PAGES: NavItemDef[] = [
  // Overview & Setup
  { id: 'executive-dashboard', label: 'Executive Dashboard', group: 'Command Center', keywords: 'kpi overview revenue profit' },
  { id: 'workspace-selector', label: 'Workspace Selector', group: 'Command Center', keywords: 'demo live switch' },
  { id: 'organization-setup', label: 'Organization Setup', group: 'Command Center', keywords: 'company org' },
  { id: 'onboarding', label: 'Onboarding Guide', group: 'Command Center', keywords: 'setup wizard' },

  // Data Hub
  { id: 'data-management', label: 'Data Management', group: 'Data Hub', keywords: 'sources connectors lineage' },
  { id: 'data-upload', label: 'Data Upload', group: 'Data Hub', keywords: 'csv excel xlsx json pdf' },
  { id: 'data-preview', label: 'Data Preview', group: 'Data Hub', keywords: 'table schema rows' },
  { id: 'data-quality', label: 'Data Quality', group: 'Data Hub', keywords: 'cleaning nulls duplicates rollback' },

  // Analytics Suite
  { id: 'business-analytics', label: 'Business Analytics', group: 'Analytics Suite', keywords: 'hr risk opportunity' },
  { id: 'sales-analytics', label: 'Sales Analytics', group: 'Analytics Suite', keywords: 'orders region channel' },
  { id: 'financial-analytics', label: 'Financial Analytics', group: 'Analytics Suite', keywords: 'pnl margin expenses budget' },
  { id: 'customer-analytics', label: 'Customer Analytics', group: 'Analytics Suite', keywords: 'clv retention churn rfm' },
  { id: 'marketing-analytics', label: 'Marketing Analytics', group: 'Analytics Suite', keywords: 'cac roas conversions' },
  { id: 'inventory-analytics', label: 'Inventory Analytics', group: 'Analytics Suite', keywords: 'stock reorder supplier' },

  // Predictive & Strategy
  { id: 'ask-bizmind', label: 'Ask BizMind', group: 'AI Intelligence', keywords: 'nl2sql natural language sql chart' },
  { id: 'forecasting', label: 'Forecasting', group: 'AI Intelligence', keywords: 'ml arima holt winters xgboost' },
  { id: 'anomaly-detection', label: 'Anomaly Detection', group: 'AI Intelligence', keywords: 'zscore outlier spike' },
  { id: 'root-cause', label: 'Root Cause Analysis', group: 'AI Intelligence', keywords: 'attribution correlation' },
  { id: 'recommendations', label: 'Recommendations', group: 'AI Intelligence', keywords: 'strategy evidence' },
  { id: 'what-if-simulator', label: 'What-If Simulator', group: 'AI Intelligence', keywords: 'monte carlo sensitivity break even' },

  // Multi-Model & Multi-Agent Lab
  { id: 'ai-model-control', label: 'AI Model Control Center', group: 'Multi-Model & Agents', keywords: 'gemini groq openrouter cloudflare ollama prompts' },
  { id: 'model-comparison', label: 'Model Comparison Lab', group: 'Multi-Model & Agents', keywords: 'benchmark latency cost json' },
  { id: 'agent-center', label: 'Agent Center', group: 'Multi-Model & Agents', keywords: '14 agents schemas' },
  { id: 'agent-config', label: 'Agent Configuration', group: 'Multi-Model & Agents', keywords: 'human gate model' },
  { id: 'workflow-builder', label: 'Workflow Builder', group: 'Multi-Model & Agents', keywords: 'langgraph pipeline' },
  { id: 'workflow-monitor', label: 'Workflow Monitor', group: 'Multi-Model & Agents', keywords: 'sse live trace' },
  { id: 'verification-center', label: 'Verification & CA4 Suite', group: 'Multi-Model & Agents', keywords: 'ca4 evaluation tests 10 scenarios' },

  // Decisions, Reports & Governance
  { id: 'decision-approval', label: 'Decision Approval Center', group: 'Governance & Ops', keywords: 'approve reject rules outcome' },
  { id: 'reports', label: 'Reports', group: 'Governance & Ops', keywords: 'pdf excel csv export' },
  { id: 'scheduled-reports', label: 'Scheduled Reports', group: 'Governance & Ops', keywords: 'automation digest' },
  { id: 'business-alerts', label: 'Business Alerts', group: 'Governance & Ops', keywords: 'notifications warnings' },
  { id: 'integrations', label: 'Integrations', group: 'Governance & Ops', keywords: 'crm erp webhook sheets' },
  { id: 'team-management', label: 'Team Management', group: 'Governance & Ops', keywords: 'invite members' },
  { id: 'roles-permissions', label: 'Roles & Permissions', group: 'Governance & Ops', keywords: 'rbac access' },
  { id: 'ai-usage-costs', label: 'AI Usage & Costs', group: 'Governance & Ops', keywords: 'tokens budget limit' },
  { id: 'audit-logs', label: 'Audit Logs', group: 'Governance & Ops', keywords: 'security events injection' },
  { id: 'org-settings', label: 'Organization Settings', group: 'Governance & Ops', keywords: 'currency industry' },
  { id: 'user-profile', label: 'User Profile', group: 'Governance & Ops', keywords: 'account theme' },
  { id: 'help-docs', label: 'Help & Documentation', group: 'Governance & Ops', keywords: 'openapi viva report guide' },
];

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: string;
  title: string;
  avatarUrl: string | null;
}

export interface Organization {
  id: string;
  name: string;
  industry: string;
  size: string;
  currency: string;
}

export interface Workspace {
  id: string;
  organization_id: string;
  name: string;
  industry: string;
  description: string | null;
  is_demo: number;
  monthly_ai_budget_usd: number;
  max_decision_amount_usd: number;
  ai_routing_mode?: string;
  preferred_model_id?: string | null;
  preferred_provider_slug?: string | null;
  user_role: string;
}
