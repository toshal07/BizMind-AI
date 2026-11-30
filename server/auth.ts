import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, verifyPassword } from './db.ts';

const RUNTIME_SECRET = process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  title: string;
  avatarUrl: string | null;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  workspaceRole?: string;
}

function hashToken(token: string): string {
  return crypto.createHmac('sha256', RUNTIME_SECRET).update(token).digest('hex');
}

export function hashUserPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function createSession(userId: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`).run(
    tokenHash, userId, expiresAt
  );

  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(userId);
  return { token, expiresAt };
}

export function revokeSession(token: string): void {
  const tokenHash = hashToken(token);
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}

export function authenticateUser(email: string, password: string): AuthUser | null {
  const row = db.prepare(`SELECT id, email, name, password_hash, role, title, avatar_url FROM users WHERE lower(email) = lower(?)`).get(email) as {
    id: string; email: string; name: string; password_hash: string; role: string; title: string; avatar_url: string | null;
  } | undefined;

  if (!row) return null;
  if (!verifyPassword(password, row.password_hash)) return null;

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    title: row.title || 'Analyst',
    avatarUrl: row.avatar_url,
  };
}

export function registerUser(email: string, name: string, password: string, orgName?: string, industry?: string): { user: AuthUser; token: string; organizationId: string; workspaceId: string } {
  const existing = db.prepare(`SELECT id FROM users WHERE lower(email) = lower(?)`).get(email);
  if (existing) {
    throw new Error('An account with this email already exists.');
  }

  const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const orgId = `org_${crypto.randomBytes(6).toString('hex')}`;
  const wsId = `ws_${crypto.randomBytes(6).toString('hex')}`;
  const pwdHash = hashUserPassword(password);

  db.prepare(`INSERT INTO users (id, email, name, password_hash, role, title) VALUES (?, ?, ?, ?, ?, ?)`).run(
    userId, email.toLowerCase().trim(), name.trim(), pwdHash, 'Admin', 'Workspace Owner'
  );

  db.prepare(`INSERT INTO organizations (id, name, industry, created_by) VALUES (?, ?, ?, ?)`).run(
    orgId, orgName?.trim() || `${name.trim()}'s Organization`, industry || 'Cross-Industry', userId
  );

  db.prepare(`INSERT INTO workspaces (id, organization_id, name, industry, description, is_demo) VALUES (?, ?, ?, ?, ?, 0)`).run(
    wsId, orgId, 'Primary Live Workspace', industry || 'Cross-Industry', 'Your dedicated live business intelligence workspace.',
  );

  db.prepare(`INSERT INTO memberships (id, user_id, organization_id, workspace_id, role) VALUES (?, ?, ?, ?, ?)`).run(
    `mem_${crypto.randomBytes(6).toString('hex')}`, userId, orgId, wsId, 'Admin'
  );

  // Also grant Analyst access to the Demo Workspace for comparison
  const demoWs = db.prepare(`SELECT id, organization_id FROM workspaces WHERE is_demo = 1 LIMIT 1`).get() as { id: string; organization_id: string } | undefined;
  if (demoWs) {
    db.prepare(`INSERT OR IGNORE INTO memberships (id, user_id, organization_id, workspace_id, role) VALUES (?, ?, ?, ?, ?)`).run(
      `mem_${crypto.randomBytes(6).toString('hex')}`, userId, demoWs.organization_id, demoWs.id, 'Analyst'
    );
  }

  const { token } = createSession(userId);
  return {
    user: { id: userId, email: email.toLowerCase().trim(), name: name.trim(), role: 'Admin', title: 'Workspace Owner', avatarUrl: null },
    token,
    organizationId: orgId,
    workspaceId: wsId,
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
  const rawToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : queryToken;

  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const tokenHash = hashToken(rawToken);
  const row = db.prepare(`
    SELECT s.expires_at, u.id, u.email, u.name, u.role, u.title, u.avatar_url
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(tokenHash) as {
    expires_at: string; id: string; email: string; name: string; role: string; title: string; avatar_url: string | null;
  } | undefined;

  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  req.user = {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    title: row.title || 'Analyst',
    avatarUrl: row.avatar_url,
  };
  next();
}

export function getUserWorkspaceRole(userId: string, workspaceId: string): string | null {
  const row = db.prepare(`
    SELECT role FROM memberships WHERE user_id = ? AND workspace_id = ? AND status = 'Active'
  `).get(userId, workspaceId) as { role: string } | undefined;
  return row ? row.role : null;
}

export function requireWorkspaceRole(allowedRoles: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const workspaceId = (req.params.workspaceId || req.body?.workspaceId || req.query.workspaceId) as string | undefined;
    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId is required.' });
      return;
    }
    const role = getUserWorkspaceRole(req.user.id, workspaceId);
    if (!role) {
      res.status(403).json({ error: 'Access denied: You do not belong to this workspace.' });
      return;
    }
    if (!allowedRoles.includes(role) && role !== 'Admin') {
      res.status(403).json({
        error: `Insufficient permissions: Role "${role}" cannot perform this action. Required: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    req.workspaceRole = role;
    next();
  };
}

export function logAudit(
  organizationId: string,
  workspaceId: string,
  actorEmail: string,
  action: string,
  resourceType: string,
  resourceId: string | null,
  details: Record<string, unknown>,
  status: 'Success' | 'Rejected' | 'Error' = 'Success'
): void {
  db.prepare(`
    INSERT INTO audit_logs (id, organization_id, workspace_id, actor_email, action, resource_type, resource_id, details_json, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `aud_${crypto.randomBytes(6).toString('hex')}`,
    organizationId,
    workspaceId,
    actorEmail,
    action,
    resourceType,
    resourceId,
    JSON.stringify(details),
    status
  );
}

export function logSecurityEvent(
  organizationId: string,
  workspaceId: string,
  eventType: string,
  severity: 'Low' | 'Medium' | 'High' | 'Critical',
  description: string,
  blocked: boolean,
  payloadExcerpt?: string
): void {
  db.prepare(`
    INSERT INTO security_events (id, organization_id, workspace_id, event_type, severity, description, blocked, payload_excerpt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `sec_${crypto.randomBytes(6).toString('hex')}`,
    organizationId,
    workspaceId,
    eventType,
    severity,
    description,
    blocked ? 1 : 0,
    payloadExcerpt ? payloadExcerpt.slice(0, 400) : null
  );
}
