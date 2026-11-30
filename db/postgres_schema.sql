-- BizMind AI PostgreSQL Production Schema (Compatible with PostgreSQL 16 + pgvector)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Analyst',
  title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  industry TEXT NOT NULL,
  size TEXT DEFAULT 'Mid-Market',
  currency TEXT DEFAULT 'USD',
  created_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  industry TEXT NOT NULL,
  description TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  monthly_ai_budget_usd NUMERIC(12,4) NOT NULL DEFAULT 25.0,
  max_decision_amount_usd NUMERIC(14,2) NOT NULL DEFAULT 250000.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'Analyst',
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, workspace_id)
);

CREATE TABLE IF NOT EXISTS datasets (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  domain TEXT NOT NULL DEFAULT 'sales',
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  row_count INTEGER NOT NULL DEFAULT 0,
  column_count INTEGER NOT NULL DEFAULT 0,
  schema_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_version INTEGER NOT NULL DEFAULT 1,
  quality_score NUMERIC(5,2) NOT NULL DEFAULT 100.0,
  status TEXT NOT NULL DEFAULT 'Ready',
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  sql_table_name TEXT,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS model_usage (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  provider_slug TEXT NOT NULL,
  model_id TEXT NOT NULL,
  task_type TEXT NOT NULL,
  prompt_version TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(12,6) NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Success',
  routing_reason TEXT,
  fallback_used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recommendations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  problem TEXT NOT NULL,
  evidence_json JSONB NOT NULL,
  proposed_action TEXT NOT NULL,
  expected_impact TEXT NOT NULL,
  estimated_cost_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  priority TEXT NOT NULL,
  risk_level TEXT NOT NULL,
  confidence NUMERIC(4,3) NOT NULL,
  assumptions_json JSONB NOT NULL,
  limitations TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'Pending',
  approval_status TEXT NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS decisions (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  recommendation_id TEXT REFERENCES recommendations(id),
  title TEXT NOT NULL,
  action_plan TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  deadline TEXT NOT NULL,
  estimated_cost_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_roi_pct NUMERIC(8,2) NOT NULL DEFAULT 0,
  actual_outcome_notes TEXT,
  actual_roi_pct NUMERIC(8,2),
  status TEXT NOT NULL DEFAULT 'Pending Approval',
  idempotency_key TEXT UNIQUE,
  rule_validation_json JSONB NOT NULL,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'Success',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ca4_test_runs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  task_number INTEGER NOT NULL,
  task_name TEXT NOT NULL,
  input_json JSONB NOT NULL,
  expected_behavior TEXT NOT NULL,
  actual_output_json JSONB NOT NULL,
  backend_evidence_json JSONB NOT NULL,
  db_evidence_json JSONB NOT NULL,
  passed BOOLEAN NOT NULL,
  explanation TEXT NOT NULL,
  executed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
