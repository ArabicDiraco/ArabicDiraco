import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { RequestEvent } from '@sveltejs/kit';
import { recordGovernanceAudit } from '../superadmin/governance';
import { getDb } from '../telebeyStore';

/**
 * Developer Application & OAuth 2.0 Credential Management (Next Level 09 — Sections 3, 4 & 14).
 *
 * Security Invariants:
 * - Reuses existing Telebey user identity (no duplicate identity store).
 * - Client secrets & OAuth access tokens are NEVER stored in plaintext (SHA-256 hash only).
 * - Client secrets are shown ONCE on creation or rotation.
 * - Production applications require explicit human Administrator approval.
 * - Developer tokens can NEVER hold internal Admin/SuperAdmin permissions.
 */

export type DevEnvironment = 'development' | 'sandbox' | 'production';
export type DevAppStatus = 'active' | 'pending_production_approval' | 'suspended' | 'revoked';

export const ALLOWED_DEV_SCOPES = [
  'customers:read',
  'products:read',
  'pricing:read',
  'telecom:read',
  'telecom:provision',
  'subscriptions:read',
  'subscriptions:write',
  'usage:read',
  'financial:read',
  'partner:read',
  'partner:write',
  'webhooks:manage',
  'sandbox:execute'
] as const;
export type DevScope = (typeof ALLOWED_DEV_SCOPES)[number];

export interface DeveloperApp {
  id: string;
  ownerUserId: string;
  ownerEmail: string;
  companyName: string;
  name: string;
  description: string;
  environment: DevEnvironment;
  status: DevAppStatus;
  clientId: string;
  secretPrefix: string;
  scopes: DevScope[];
  rateLimitPerMin: number;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureDevAppTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_dev_apps (
          id TEXT PRIMARY KEY,
          owner_user_id TEXT NOT NULL,
          owner_email TEXT NOT NULL,
          company_name TEXT NOT NULL DEFAULT '',
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          environment TEXT NOT NULL DEFAULT 'sandbox',
          status TEXT NOT NULL DEFAULT 'active',
          client_id TEXT NOT NULL UNIQUE,
          secret_prefix TEXT NOT NULL,
          client_secret_hash TEXT NOT NULL,
          scopes_json TEXT NOT NULL,
          rate_limit_per_min INTEGER NOT NULL DEFAULT 120,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_dev_tokens (
          id TEXT PRIMARY KEY,
          app_id TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          environment TEXT NOT NULL,
          scopes_json TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          revoked INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_dev_apps_owner ON telebey_dev_apps (owner_user_id, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_dev_tokens_app ON telebey_dev_tokens (app_id, revoked)'
      ],
      'write'
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

function sha256(val: string): string {
  return createHash('sha256').update(val).digest('hex');
}

function safeHexEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ba.length > 0 && ba.length === bb.length && timingSafeEqual(ba, bb);
}

function sanitizeScopes(raw?: string[]): DevScope[] {
  const allowed = new Set<string>(ALLOWED_DEV_SCOPES);
  const picked = (raw ?? ['products:read', 'pricing:read', 'sandbox:execute']).filter((s) => allowed.has(s)) as DevScope[];
  return picked.length ? [...new Set(picked)] : ['products:read', 'sandbox:execute'];
}

function mapApp(r: Record<string, unknown>): DeveloperApp {
  return {
    id: String(r.id),
    ownerUserId: String(r.owner_user_id),
    ownerEmail: String(r.owner_email),
    companyName: String(r.company_name ?? ''),
    name: String(r.name),
    description: String(r.description ?? ''),
    environment: String(r.environment) as DevEnvironment,
    status: String(r.status) as DevAppStatus,
    clientId: String(r.client_id),
    secretPrefix: String(r.secret_prefix),
    scopes: JSON.parse(String(r.scopes_json ?? '[]')) as DevScope[],
    rateLimitPerMin: Number(r.rate_limit_per_min),
    expiresAt: String(r.expires_at),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function createDeveloperApp(input: {
  ownerUserId: string;
  ownerEmail: string;
  companyName?: string;
  name: string;
  description?: string;
  environment?: DevEnvironment;
  scopes?: string[];
}): Promise<{ app: DeveloperApp; clientSecret: string }> {
  const db = await ensureDevAppTables();
  const env: DevEnvironment = input.environment ?? 'sandbox';
  const id = `app_${randomUUID().slice(0, 10)}`;
  const envPrefix = env === 'production' ? 'live' : env === 'development' ? 'dev' : 'sbx';
  const clientId = `tb_${envPrefix}_${randomBytes(8).toString('hex')}`;
  const clientSecret = `tbs_${envPrefix}_${randomBytes(24).toString('base64url')}`;
  const secretPrefix = clientSecret.slice(0, 14);
  const scopes = sanitizeScopes(input.scopes);
  const status: DevAppStatus = env === 'production' ? 'pending_production_approval' : 'active';
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 365 * 86_400_000).toISOString();
  const rateLimitPerMin = env === 'production' ? 600 : 120;

  await db.execute({
    sql: `INSERT INTO telebey_dev_apps
      (id, owner_user_id, owner_email, company_name, name, description, environment, status, client_id, secret_prefix, client_secret_hash, scopes_json, rate_limit_per_min, expires_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.ownerUserId,
      input.ownerEmail,
      (input.companyName ?? '').trim().slice(0, 160),
      input.name.trim().slice(0, 120),
      (input.description ?? '').trim().slice(0, 500),
      env,
      status,
      clientId,
      secretPrefix,
      sha256(clientSecret),
      JSON.stringify(scopes),
      rateLimitPerMin,
      expiresAt,
      now,
      now
    ]
  });

  return {
    clientSecret,
    app: {
      id,
      ownerUserId: input.ownerUserId,
      ownerEmail: input.ownerEmail,
      companyName: (input.companyName ?? '').trim().slice(0, 160),
      name: input.name.trim().slice(0, 120),
      description: (input.description ?? '').trim().slice(0, 500),
      environment: env,
      status,
      clientId,
      secretPrefix,
      scopes,
      rateLimitPerMin,
      expiresAt,
      createdAt: now,
      updatedAt: now
    }
  };
}

export async function listDeveloperApps(ownerUserId?: string | null): Promise<DeveloperApp[]> {
  const db = await ensureDevAppTables();
  const res = ownerUserId
    ? await db.execute({ sql: 'SELECT * FROM telebey_dev_apps WHERE owner_user_id = ? ORDER BY created_at DESC LIMIT 100', args: [ownerUserId] })
    : await db.execute('SELECT * FROM telebey_dev_apps ORDER BY created_at DESC LIMIT 200');
  return res.rows.map((r) => mapApp(r as Record<string, unknown>));
}

export async function rotateAppSecret(appId: string, ownerUserId: string, isAdmin = false) {
  const db = await ensureDevAppTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_dev_apps WHERE id = ?', args: [appId] });
  if (!res.rows[0]) throw new Error('Developer application not found.');
  const app = mapApp(res.rows[0] as Record<string, unknown>);
  if (!isAdmin && app.ownerUserId !== ownerUserId) throw new Error('Forbidden: not application owner.');
  if (app.status === 'revoked') throw new Error('Cannot rotate credentials of a revoked application.');

  const envPrefix = app.environment === 'production' ? 'live' : app.environment === 'development' ? 'dev' : 'sbx';
  const clientSecret = `tbs_${envPrefix}_${randomBytes(24).toString('base64url')}`;
  const now = new Date().toISOString();

  await db.batch(
    [
      {
        sql: 'UPDATE telebey_dev_apps SET secret_prefix = ?, client_secret_hash = ?, updated_at = ? WHERE id = ?',
        args: [clientSecret.slice(0, 14), sha256(clientSecret), now, appId]
      },
      // Revoke all previously issued access tokens on rotation
      { sql: 'UPDATE telebey_dev_tokens SET revoked = 1 WHERE app_id = ?', args: [appId] }
    ],
    'write'
  );

  return { app: { ...app, secretPrefix: clientSecret.slice(0, 14), updatedAt: now }, clientSecret };
}

export async function revokeDeveloperApp(appId: string, ownerUserId: string, isAdmin = false) {
  const db = await ensureDevAppTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_dev_apps WHERE id = ?', args: [appId] });
  if (!res.rows[0]) throw new Error('Developer application not found.');
  const app = mapApp(res.rows[0] as Record<string, unknown>);
  if (!isAdmin && app.ownerUserId !== ownerUserId) throw new Error('Forbidden: not application owner.');

  const now = new Date().toISOString();
  await db.batch(
    [
      { sql: "UPDATE telebey_dev_apps SET status = 'revoked', updated_at = ? WHERE id = ?", args: [now, appId] },
      { sql: 'UPDATE telebey_dev_tokens SET revoked = 1 WHERE app_id = ?', args: [appId] }
    ],
    'write'
  );
  return { ...app, status: 'revoked' as const, updatedAt: now };
}

export async function approveProductionApp(appId: string, reviewer: string) {
  const db = await ensureDevAppTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_dev_apps WHERE id = ?', args: [appId] });
  if (!res.rows[0]) throw new Error('Developer application not found.');
  const app = mapApp(res.rows[0] as Record<string, unknown>);
  const now = new Date().toISOString();

  await db.execute({ sql: "UPDATE telebey_dev_apps SET status = 'active', updated_at = ? WHERE id = ?", args: [now, appId] });
  await recordGovernanceAudit({
    actorIdentity: reviewer,
    actorType: 'human_admin',
    action: 'developer.app.production_approved',
    affectedResource: `dev_app:${appId}`,
    previousValue: app.status,
    newValue: 'active',
    result: 'success'
  });
  return { ...app, status: 'active' as const, updatedAt: now };
}

/** OAuth 2.0 `client_credentials` token issuance with 1-hour expiry and strict scope intersection. */
export async function issueOAuthAccessToken(input: {
  clientId: string;
  clientSecret: string;
  requestedScopes?: string[];
}) {
  const db = await ensureDevAppTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_dev_apps WHERE client_id = ?', args: [input.clientId.trim()] });
  if (!res.rows[0]) return { ok: false as const, status: 401 as const, code: 'INVALID_CLIENT', message: 'Invalid client_id or client_secret.' };

  const storedHash = String(res.rows[0].client_secret_hash);
  if (!safeHexEqual(sha256(input.clientSecret), storedHash)) {
    return { ok: false as const, status: 401 as const, code: 'INVALID_CLIENT', message: 'Invalid client_id or client_secret.' };
  }

  const app = mapApp(res.rows[0] as Record<string, unknown>);
  if (app.status !== 'active') {
    return {
      ok: false as const,
      status: 403 as const,
      code: app.status === 'pending_production_approval' ? 'PRODUCTION_APPROVAL_REQUIRED' : 'APP_INACTIVE',
      message: `Application status is "${app.status}".`
    };
  }
  if (Date.parse(app.expiresAt) < Date.now()) {
    return { ok: false as const, status: 401 as const, code: 'CREDENTIAL_EXPIRED', message: 'Application credential expired; rotate secret.' };
  }

  const grantedScopes = input.requestedScopes?.length
    ? app.scopes.filter((s) => input.requestedScopes!.includes(s))
    : app.scopes;
  const envPrefix = app.environment === 'production' ? 'live' : 'sbx';
  const accessToken = `tb_tok_${envPrefix}_${randomBytes(24).toString('base64url')}`;
  const expiresIn = 3600;
  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

  await db.execute({
    sql: 'INSERT INTO telebey_dev_tokens (id, app_id, token_hash, environment, scopes_json, expires_at, revoked, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)',
    args: [`tok_${randomUUID().slice(0, 10)}`, app.id, sha256(accessToken), app.environment, JSON.stringify(grantedScopes), expiresAt, new Date().toISOString()]
  });

  return {
    ok: true as const,
    token_type: 'Bearer',
    access_token: accessToken,
    expires_in: expiresIn,
    scope: grantedScopes.join(' '),
    environment: app.environment,
    appId: app.id
  };
}

export async function authenticateDevBearer(
  event: RequestEvent,
  requiredScope?: DevScope
): Promise<
  | { ok: true; app: DeveloperApp; scopes: DevScope[]; environment: DevEnvironment }
  | { ok: false; status: 401 | 403; code: string; message: string }
> {
  const auth = event.request.headers.get('authorization')?.trim() ?? '';
  if (!/^Bearer\s+tb_tok_/i.test(auth)) {
    return { ok: false, status: 401, code: 'DEV_TOKEN_REQUIRED', message: 'Bearer OAuth 2.0 developer token (tb_tok_...) is required.' };
  }
  const rawToken = auth.replace(/^Bearer\s+/i, '').trim();
  const db = await ensureDevAppTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_dev_tokens WHERE token_hash = ?', args: [sha256(rawToken)] });
  if (!res.rows[0] || Boolean(res.rows[0].revoked)) {
    return { ok: false, status: 401, code: 'INVALID_OR_REVOKED_TOKEN', message: 'Access token is invalid or revoked.' };
  }
  if (Date.parse(String(res.rows[0].expires_at)) < Date.now()) {
    return { ok: false, status: 401, code: 'TOKEN_EXPIRED', message: 'Access token has expired.' };
  }

  const appRes = await db.execute({ sql: 'SELECT * FROM telebey_dev_apps WHERE id = ?', args: [String(res.rows[0].app_id)] });
  if (!appRes.rows[0]) return { ok: false, status: 401, code: 'APP_NOT_FOUND', message: 'Backing application no longer exists.' };
  const app = mapApp(appRes.rows[0] as Record<string, unknown>);
  if (app.status !== 'active') return { ok: false, status: 403, code: 'APP_INACTIVE', message: `Application is ${app.status}.` };

  const scopes = JSON.parse(String(res.rows[0].scopes_json ?? '[]')) as DevScope[];
  if (requiredScope && !scopes.includes(requiredScope)) {
    return { ok: false, status: 403, code: 'INSUFFICIENT_SCOPE', message: `Token lacks required OAuth scope "${requiredScope}".` };
  }

  return { ok: true, app, scopes, environment: app.environment };
}
