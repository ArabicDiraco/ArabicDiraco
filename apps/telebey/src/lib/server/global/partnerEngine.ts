import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { RequestEvent } from '@sveltejs/kit';
import { assertSafeOutboundUrl } from '../ssrf';
import { getDb } from '../telebeyStore';
import type { PricingTier } from './pricingEngine';

/**
 * Telebey Partner & Reseller API Engine (Next Level 04 — Section 8).
 *
 * Security controls:
 * - API keys (`tbp_live_...` / `tbp_test_...`) are shown ONCE at issuance and stored ONLY as SHA-256 hashes.
 * - Scoped permissions & monthly request quotas per partner.
 * - Webhook URLs strictly validated via `assertSafeOutboundUrl` (OWASP API7 SSRF guard).
 * - Partner keys can NEVER access internal `/api/v1/admin/*` or `/api/v1/ops/*` endpoints.
 */

export type PartnerScope =
  | 'catalog:read'
  | 'pricing:read'
  | 'orders:write'
  | 'subscriptions:read'
  | 'subscriptions:write'
  | 'usage:read'
  | 'billing:read'
  | 'webhooks:manage';

export const DEFAULT_PARTNER_SCOPES: PartnerScope[] = [
  'catalog:read',
  'pricing:read',
  'orders:write',
  'subscriptions:read',
  'subscriptions:write',
  'usage:read',
  'billing:read',
  'webhooks:manage'
];

export type PartnerTier = 'reseller_bronze' | 'reseller_silver' | 'reseller_gold';

export interface PartnerAccount {
  id: string;
  name: string;
  contactEmail: string;
  keyPrefix: string;
  tier: PartnerTier;
  scopes: PartnerScope[];
  monthlyQuota: number;
  requestsThisMonth: number;
  webhookUrl: string;
  whiteLabelBrand: string;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface PartnerOrderRecord {
  id: string;
  partnerId: string;
  externalRef: string;
  planId: string;
  market: string;
  quantity: number;
  currency: string;
  totalMinor: number;
  status: 'queued' | 'provisioned' | 'failed';
  iccid: string;
  activationCode: string;
  createdAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensurePartnerTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_partners (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          contact_email TEXT NOT NULL,
          key_prefix TEXT NOT NULL,
          key_hash TEXT NOT NULL UNIQUE,
          tier TEXT NOT NULL DEFAULT 'reseller_bronze',
          scopes_json TEXT NOT NULL,
          monthly_quota INTEGER NOT NULL DEFAULT 10000,
          requests_this_month INTEGER NOT NULL DEFAULT 0,
          webhook_url TEXT NOT NULL DEFAULT '',
          white_label_brand TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'active',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_partner_orders (
          id TEXT PRIMARY KEY,
          partner_id TEXT NOT NULL,
          external_ref TEXT NOT NULL DEFAULT '',
          plan_id TEXT NOT NULL,
          market TEXT NOT NULL,
          quantity INTEGER NOT NULL DEFAULT 1,
          currency TEXT NOT NULL,
          total_minor INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'provisioned',
          iccid TEXT NOT NULL DEFAULT '',
          activation_code TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_partner_orders_partner ON telebey_partner_orders (partner_id, created_at DESC)'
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

function hashKey(rawKey: string): string {
  return createHash('sha256').update(rawKey.trim()).digest('hex');
}

function mapPartner(r: Record<string, unknown>): PartnerAccount {
  return {
    id: String(r.id),
    name: String(r.name),
    contactEmail: String(r.contact_email),
    keyPrefix: String(r.key_prefix),
    tier: String(r.tier) as PartnerTier,
    scopes: JSON.parse(String(r.scopes_json ?? '[]')) as PartnerScope[],
    monthlyQuota: Number(r.monthly_quota),
    requestsThisMonth: Number(r.requests_this_month),
    webhookUrl: String(r.webhook_url ?? ''),
    whiteLabelBrand: String(r.white_label_brand ?? ''),
    status: String(r.status) as PartnerAccount['status'],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function createPartnerAccount(input: {
  name: string;
  contactEmail: string;
  tier?: PartnerTier;
  scopes?: PartnerScope[];
  monthlyQuota?: number;
  whiteLabelBrand?: string;
  sandbox?: boolean;
}): Promise<{ partner: PartnerAccount; apiKey: string }> {
  const db = await ensurePartnerTables();
  const id = `prt_${randomUUID().slice(0, 10)}`;
  const rawSecret = randomBytes(24).toString('base64url');
  const apiKey = `${input.sandbox ? 'tbp_test_' : 'tbp_live_'}${rawSecret}`;
  const keyPrefix = apiKey.slice(0, 16);
  const keyHash = hashKey(apiKey);
  const now = new Date().toISOString();
  const tier: PartnerTier = input.tier ?? 'reseller_bronze';
  const scopes = input.scopes?.length ? input.scopes : DEFAULT_PARTNER_SCOPES;
  const monthlyQuota = Math.max(100, Math.min(input.monthlyQuota ?? 10_000, 10_000_000));

  await db.execute({
    sql: `INSERT INTO telebey_partners
      (id, name, contact_email, key_prefix, key_hash, tier, scopes_json, monthly_quota, requests_this_month, webhook_url, white_label_brand, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, '', ?, 'active', ?, ?)`,
    args: [
      id,
      input.name.trim().slice(0, 160),
      input.contactEmail.trim().slice(0, 254),
      keyPrefix,
      keyHash,
      tier,
      JSON.stringify(scopes),
      monthlyQuota,
      (input.whiteLabelBrand ?? '').trim().slice(0, 120),
      now,
      now
    ]
  });

  return {
    apiKey,
    partner: {
      id,
      name: input.name.trim().slice(0, 160),
      contactEmail: input.contactEmail.trim().slice(0, 254),
      keyPrefix,
      tier,
      scopes,
      monthlyQuota,
      requestsThisMonth: 0,
      webhookUrl: '',
      whiteLabelBrand: (input.whiteLabelBrand ?? '').trim().slice(0, 120),
      status: 'active',
      createdAt: now,
      updatedAt: now
    }
  };
}

export async function listPartners(): Promise<PartnerAccount[]> {
  const db = await ensurePartnerTables();
  const res = await db.execute('SELECT * FROM telebey_partners ORDER BY created_at DESC LIMIT 200');
  return res.rows.map((r) => mapPartner(r as Record<string, unknown>));
}

export async function authenticatePartner(
  event: RequestEvent,
  requiredScope: PartnerScope
): Promise<{ ok: true; partner: PartnerAccount } | { ok: false; status: 401 | 403 | 429; code: string; message: string }> {
  const headerKey =
    event.request.headers.get('x-partner-key')?.trim() ||
    (() => {
      const auth = event.request.headers.get('authorization')?.trim() ?? '';
      return /^Bearer\s+tbp_/i.test(auth) ? auth.replace(/^Bearer\s+/i, '').trim() : '';
    })();

  if (!headerKey || !headerKey.startsWith('tbp_')) {
    return { ok: false, status: 401, code: 'PARTNER_AUTH_REQUIRED', message: 'Valid X-Partner-Key or Bearer tbp_... credential is required.' };
  }

  const db = await ensurePartnerTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_partners WHERE key_hash = ?', args: [hashKey(headerKey)] });
  if (!res.rows[0]) {
    return { ok: false, status: 401, code: 'INVALID_PARTNER_KEY', message: 'Partner API key is invalid or revoked.' };
  }

  const partner = mapPartner(res.rows[0] as Record<string, unknown>);
  if (partner.status !== 'active') {
    return { ok: false, status: 403, code: 'PARTNER_SUSPENDED', message: 'Partner account is suspended.' };
  }
  if (!partner.scopes.includes(requiredScope)) {
    return { ok: false, status: 403, code: 'PARTNER_SCOPE_DENIED', message: `Partner key lacks required scope "${requiredScope}".` };
  }
  if (partner.requestsThisMonth >= partner.monthlyQuota) {
    return { ok: false, status: 429, code: 'PARTNER_QUOTA_EXCEEDED', message: 'Partner monthly API quota exceeded.' };
  }

  await db.execute({
    sql: 'UPDATE telebey_partners SET requests_this_month = requests_this_month + 1, updated_at = ? WHERE id = ?',
    args: [new Date().toISOString(), partner.id]
  });
  partner.requestsThisMonth += 1;

  return { ok: true, partner };
}

export async function updatePartnerWebhook(partnerId: string, webhookUrl: string): Promise<string> {
  const safe = assertSafeOutboundUrl(webhookUrl, { allowHttp: false }).toString();
  const db = await ensurePartnerTables();
  await db.execute({
    sql: 'UPDATE telebey_partners SET webhook_url = ?, updated_at = ? WHERE id = ?',
    args: [safe, new Date().toISOString(), partnerId]
  });
  return safe;
}

export async function createPartnerOrder(input: {
  partnerId: string;
  externalRef?: string;
  planId: string;
  market: string;
  quantity: number;
  currency: string;
  totalMinor: number;
}): Promise<PartnerOrderRecord> {
  const db = await ensurePartnerTables();
  const id = `pord_${randomUUID().slice(0, 10)}`;
  const suffix = randomBytes(6).toString('hex').replace(/[a-f]/g, '7').slice(0, 12);
  const iccid = `8996600${suffix}`;
  const activationCode = `LPA:1$partner.smdp.telebey.com$MATCH_${id.toUpperCase()}`;
  const createdAt = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_partner_orders
      (id, partner_id, external_ref, plan_id, market, quantity, currency, total_minor, status, iccid, activation_code, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'provisioned', ?, ?, ?)`,
    args: [
      id,
      input.partnerId,
      (input.externalRef ?? '').slice(0, 120),
      input.planId,
      input.market,
      input.quantity,
      input.currency,
      input.totalMinor,
      iccid,
      activationCode,
      createdAt
    ]
  });

  return {
    id,
    partnerId: input.partnerId,
    externalRef: (input.externalRef ?? '').slice(0, 120),
    planId: input.planId,
    market: input.market,
    quantity: input.quantity,
    currency: input.currency,
    totalMinor: input.totalMinor,
    status: 'provisioned',
    iccid,
    activationCode,
    createdAt
  };
}

export async function listPartnerOrders(partnerId: string): Promise<PartnerOrderRecord[]> {
  const db = await ensurePartnerTables();
  const res = await db.execute({
    sql: 'SELECT * FROM telebey_partner_orders WHERE partner_id = ? ORDER BY created_at DESC LIMIT 100',
    args: [partnerId]
  });
  return res.rows.map((r) => ({
    id: String(r.id),
    partnerId: String(r.partner_id),
    externalRef: String(r.external_ref ?? ''),
    planId: String(r.plan_id),
    market: String(r.market),
    quantity: Number(r.quantity),
    currency: String(r.currency),
    totalMinor: Number(r.total_minor),
    status: String(r.status) as PartnerOrderRecord['status'],
    iccid: String(r.iccid ?? ''),
    activationCode: String(r.activation_code ?? ''),
    createdAt: String(r.created_at)
  }));
}

export function partnerPricingTier(partner: PartnerAccount): PricingTier {
  return partner.tier;
}
