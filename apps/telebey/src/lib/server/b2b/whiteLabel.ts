import { cached, invalidateCache } from '../fastCache';
import { assertSafeOutboundUrl } from '../ssrf';
import { getDb } from '../telebeyStore';

/**
 * Multi-Tenant White-Label Configuration Engine (Next Level 05 — Section 8).
 * One shared Telebey backend serving strictly isolated white-label tenant storefronts,
 * custom domains, branding, allowed markets/catalogs, retail markups, and support details.
 */

export interface WhiteLabelConfig {
  orgId: string;
  customDomain: string;
  brandName: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  allowedMarkets: string[];
  allowedPlanIds: string[]; // empty = all active Telebey plans
  retailMarkupPct: number;
  paymentMode: 'telebey_checkout' | 'partner_stripe_connect' | 'partner_invoiced';
  supportEmail: string;
  supportUrl: string;
  notificationTemplates: {
    esimReadySubject: string;
    welcomeMessage: string;
  };
  enabled: boolean;
  updatedAt: string;
}

const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

let ready: Promise<unknown> | null = null;

async function ensureWhiteLabelTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_whitelabel_tenants (
          org_id TEXT PRIMARY KEY,
          custom_domain TEXT NOT NULL UNIQUE,
          brand_name TEXT NOT NULL,
          logo_url TEXT NOT NULL DEFAULT '',
          primary_color TEXT NOT NULL DEFAULT '#2296f3',
          accent_color TEXT NOT NULL DEFAULT '#0f172a',
          allowed_markets_json TEXT NOT NULL DEFAULT '["SA","AE"]',
          allowed_plan_ids_json TEXT NOT NULL DEFAULT '[]',
          retail_markup_pct REAL NOT NULL DEFAULT 15,
          payment_mode TEXT NOT NULL DEFAULT 'telebey_checkout',
          support_email TEXT NOT NULL DEFAULT '',
          support_url TEXT NOT NULL DEFAULT '',
          templates_json TEXT NOT NULL DEFAULT '{}',
          enabled INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_wl_domain ON telebey_whitelabel_tenants (custom_domain)'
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

function mapRow(r: Record<string, unknown>): WhiteLabelConfig {
  return {
    orgId: String(r.org_id),
    customDomain: String(r.custom_domain),
    brandName: String(r.brand_name),
    logoUrl: String(r.logo_url ?? ''),
    primaryColor: String(r.primary_color ?? '#2296f3'),
    accentColor: String(r.accent_color ?? '#0f172a'),
    allowedMarkets: JSON.parse(String(r.allowed_markets_json ?? '["SA"]')) as string[],
    allowedPlanIds: JSON.parse(String(r.allowed_plan_ids_json ?? '[]')) as string[],
    retailMarkupPct: Number(r.retail_markup_pct ?? 15),
    paymentMode: String(r.payment_mode) as WhiteLabelConfig['paymentMode'],
    supportEmail: String(r.support_email ?? ''),
    supportUrl: String(r.support_url ?? ''),
    notificationTemplates: JSON.parse(
      String(r.templates_json ?? '{"esimReadySubject":"Your eSIM is ready","welcomeMessage":"Welcome"}')
    ) as WhiteLabelConfig['notificationTemplates'],
    enabled: Boolean(r.enabled),
    updatedAt: String(r.updated_at)
  };
}

export async function upsertWhiteLabelConfig(input: Partial<WhiteLabelConfig> & { orgId: string; customDomain: string; brandName: string }) {
  const domain = input.customDomain.trim().toLowerCase();
  if (!DOMAIN_RE.test(domain)) {
    throw new Error('customDomain must be a valid public hostname (e.g. esim.partnerbrand.com).');
  }
  const logoUrl = input.logoUrl?.trim() ? assertSafeOutboundUrl(input.logoUrl, { allowHttp: false }).toString() : '';
  const supportUrl = input.supportUrl?.trim() ? assertSafeOutboundUrl(input.supportUrl, { allowHttp: false }).toString() : '';
  const primaryColor = input.primaryColor && HEX_COLOR_RE.test(input.primaryColor) ? input.primaryColor : '#2296f3';
  const accentColor = input.accentColor && HEX_COLOR_RE.test(input.accentColor) ? input.accentColor : '#0f172a';
  const retailMarkupPct = Math.min(Math.max(input.retailMarkupPct ?? 15, 0), 200);
  const now = new Date().toISOString();

  const config: WhiteLabelConfig = {
    orgId: input.orgId.trim(),
    customDomain: domain,
    brandName: input.brandName.trim().slice(0, 120),
    logoUrl,
    primaryColor,
    accentColor,
    allowedMarkets: input.allowedMarkets?.length ? input.allowedMarkets.map((m) => m.toUpperCase()) : ['SA', 'AE'],
    allowedPlanIds: input.allowedPlanIds ?? [],
    retailMarkupPct,
    paymentMode: input.paymentMode ?? 'telebey_checkout',
    supportEmail: (input.supportEmail ?? '').trim().slice(0, 254),
    supportUrl,
    notificationTemplates: {
      esimReadySubject: input.notificationTemplates?.esimReadySubject?.slice(0, 160) || `Your ${input.brandName.trim()} eSIM is ready`,
      welcomeMessage: input.notificationTemplates?.welcomeMessage?.slice(0, 500) || `Welcome to ${input.brandName.trim()}`
    },
    enabled: input.enabled ?? true,
    updatedAt: now
  };

  const db = await ensureWhiteLabelTable();
  await db.execute({
    sql: `INSERT INTO telebey_whitelabel_tenants
      (org_id, custom_domain, brand_name, logo_url, primary_color, accent_color, allowed_markets_json, allowed_plan_ids_json, retail_markup_pct, payment_mode, support_email, support_url, templates_json, enabled, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(org_id) DO UPDATE SET
        custom_domain = excluded.custom_domain,
        brand_name = excluded.brand_name,
        logo_url = excluded.logo_url,
        primary_color = excluded.primary_color,
        accent_color = excluded.accent_color,
        allowed_markets_json = excluded.allowed_markets_json,
        allowed_plan_ids_json = excluded.allowed_plan_ids_json,
        retail_markup_pct = excluded.retail_markup_pct,
        payment_mode = excluded.payment_mode,
        support_email = excluded.support_email,
        support_url = excluded.support_url,
        templates_json = excluded.templates_json,
        enabled = excluded.enabled,
        updated_at = excluded.updated_at`,
    args: [
      config.orgId,
      config.customDomain,
      config.brandName,
      config.logoUrl,
      config.primaryColor,
      config.accentColor,
      JSON.stringify(config.allowedMarkets),
      JSON.stringify(config.allowedPlanIds),
      config.retailMarkupPct,
      config.paymentMode,
      config.supportEmail,
      config.supportUrl,
      JSON.stringify(config.notificationTemplates),
      config.enabled ? 1 : 0,
      now
    ]
  });

  invalidateCache('b2b:wl:');
  return config;
}

/** Public-safe storefront branding resolver (never exposes internal financial/org IDs). */
export async function resolveWhiteLabelByDomain(customDomain: string) {
  const domain = customDomain.trim().toLowerCase();
  return cached(`b2b:wl:${domain}`, 30_000, async () => {
    const db = await ensureWhiteLabelTable();
    const res = await db.execute({ sql: 'SELECT * FROM telebey_whitelabel_tenants WHERE custom_domain = ? AND enabled = 1', args: [domain] });
    if (!res.rows[0]) return null;
    const cfg = mapRow(res.rows[0] as Record<string, unknown>);
    return {
      customDomain: cfg.customDomain,
      brandName: cfg.brandName,
      logoUrl: cfg.logoUrl || null,
      primaryColor: cfg.primaryColor,
      accentColor: cfg.accentColor,
      allowedMarkets: cfg.allowedMarkets,
      paymentMode: cfg.paymentMode,
      supportEmail: cfg.supportEmail || null,
      supportUrl: cfg.supportUrl || null,
      notificationTemplates: cfg.notificationTemplates
    };
  });
}

export async function listWhiteLabelConfigs(): Promise<WhiteLabelConfig[]> {
  const db = await ensureWhiteLabelTable();
  const res = await db.execute('SELECT * FROM telebey_whitelabel_tenants ORDER BY updated_at DESC LIMIT 200');
  return res.rows.map((r) => mapRow(r as Record<string, unknown>));
}
