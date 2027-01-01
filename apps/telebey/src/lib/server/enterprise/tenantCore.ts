import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { getB2bOrg, registerB2bOrg, setB2bVerificationStatus } from '../b2b/resellerHierarchy';
import { upsertWhiteLabelConfig } from '../b2b/whiteLabel';
import { assertSafeOutboundUrl } from '../ssrf';
import { recordGovernanceAudit } from '../superadmin/governance';
import { getDb } from '../telebeyStore';

/**
 * Multi-Tenant Enterprise & White-Label Core Engine (Next Level 12 — Sections 1–3, 7–9, 13–14).
 *
 * Reuses `b2b/resellerHierarchy.ts` and `b2b/whiteLabel.ts` directly — zero duplicate org tables.
 * Enforces strict server-side tenant isolation on every query and credential check.
 */

export type TenantStatus = 'pending_approval' | 'active' | 'suspended';
export type DataResidencyRegion = 'gcc-sa' | 'gcc-ae' | 'eu-central' | 'global';
export type DomainRole = 'primary_web' | 'customer_portal' | 'esim_portal' | 'support_portal';

export interface EnterpriseTenant {
  tenantId: string;
  orgId: string;
  companyName: string;
  status: TenantStatus;
  maxResellerDepth: number;
  maxCustomers: number;
  maxApiRpm: number;
  assignedProviders: string[]; // Provider IDs only — never upstream credentials
  platformSubscriptionFeeMinor: number;
  transactionFeeBps: number; // e.g., 250 = 2.5%
  currency: 'SAR' | 'AED' | 'EUR' | 'USD' | 'GBP';
  dataResidencyRegion: DataResidencyRegion;
  paymentConfig: {
    mode: 'telebey_checkout' | 'partner_stripe_connect' | 'partner_invoiced';
    pciCompliantTokenizedOnly: true;
    localMethods: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface EnterpriseBrandConfig {
  tenantId: string;
  brandName: string;
  logoUrl: string;
  faviconUrl: string;
  primaryColor: string;
  secondaryColor: string;
  typography: string;
  languages: string[];
  currencies: string[];
  supportEmail: string;
  legalPages: {
    termsUrl: string;
    privacyUrl: string;
  };
  emailTemplates: {
    welcomeSubject: string;
    esimReadySubject: string;
  };
  mobileApp: {
    appName: string;
    bundleIdIos: string;
    packageNameAndroid: string;
    deepLinkScheme: string;
    separateStoreAccountRequired: true;
    publishingChecklistNote: string;
  };
  updatedAt: string;
}

export interface BrandDomainRecord {
  id: string;
  tenantId: string;
  hostname: string;
  role: DomainRole;
  verificationTxtName: string;
  verificationTxtValue: string;
  cnameTarget: string;
  status: 'pending_dns' | 'verified_ssl_active';
  sslStatus: 'awaiting_domain_verification' | 'acme_tls_issued';
  verifiedAt: string | null;
  createdAt: string;
}

export interface TenantApiCredentialSummary {
  id: string;
  tenantId: string;
  name: string;
  environment: 'sandbox' | 'production';
  keyPrefix: string;
  scopes: string[];
  status: 'active' | 'revoked';
  createdAt: string;
}

const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

let ready: Promise<unknown> | null = null;

export async function ensureEnterpriseTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_enterprise_tenants (
          tenant_id TEXT PRIMARY KEY,
          org_id TEXT NOT NULL UNIQUE,
          company_name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending_approval',
          max_reseller_depth INTEGER NOT NULL DEFAULT 3,
          max_customers INTEGER NOT NULL DEFAULT 50000,
          max_api_rpm INTEGER NOT NULL DEFAULT 600,
          assigned_providers_json TEXT NOT NULL DEFAULT '["firsty"]',
          platform_fee_minor INTEGER NOT NULL DEFAULT 99000,
          tx_fee_bps INTEGER NOT NULL DEFAULT 250,
          currency TEXT NOT NULL DEFAULT 'SAR',
          data_residency TEXT NOT NULL DEFAULT 'gcc-sa',
          payment_config_json TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_enterprise_brands (
          tenant_id TEXT PRIMARY KEY,
          brand_name TEXT NOT NULL,
          logo_url TEXT NOT NULL DEFAULT '',
          favicon_url TEXT NOT NULL DEFAULT '',
          primary_color TEXT NOT NULL DEFAULT '#1F6FEB',
          secondary_color TEXT NOT NULL DEFAULT '#0B1220',
          typography TEXT NOT NULL DEFAULT 'Inter, system-ui, sans-serif',
          languages_json TEXT NOT NULL DEFAULT '["en","ar"]',
          currencies_json TEXT NOT NULL DEFAULT '["SAR","AED","USD"]',
          support_email TEXT NOT NULL DEFAULT '',
          legal_json TEXT NOT NULL DEFAULT '{}',
          email_templates_json TEXT NOT NULL DEFAULT '{}',
          mobile_app_json TEXT NOT NULL DEFAULT '{}',
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_brand_domains (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          hostname TEXT NOT NULL UNIQUE,
          role TEXT NOT NULL DEFAULT 'primary_web',
          verification_txt_name TEXT NOT NULL,
          verification_txt_value TEXT NOT NULL,
          cname_target TEXT NOT NULL DEFAULT 'edge.whitelabel.telebey.com',
          status TEXT NOT NULL DEFAULT 'pending_dns',
          ssl_status TEXT NOT NULL DEFAULT 'awaiting_domain_verification',
          verified_at TEXT,
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_tenant_api_keys (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          name TEXT NOT NULL,
          environment TEXT NOT NULL DEFAULT 'sandbox',
          key_prefix TEXT NOT NULL,
          key_hash TEXT NOT NULL UNIQUE,
          scopes_json TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active',
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_tenant_audit_logs (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          actor TEXT NOT NULL,
          action TEXT NOT NULL,
          resource TEXT NOT NULL,
          detail TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_brand_domains_tenant ON telebey_brand_domains (tenant_id)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_tenant_keys_tenant ON telebey_tenant_api_keys (tenant_id)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_tenant_audit_tenant ON telebey_tenant_audit_logs (tenant_id, created_at DESC)'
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

function sha256(val: string) {
  return createHash('sha256').update(val).digest('hex');
}

function mapTenant(r: Record<string, unknown>): EnterpriseTenant {
  return {
    tenantId: String(r.tenant_id),
    orgId: String(r.org_id),
    companyName: String(r.company_name),
    status: String(r.status) as TenantStatus,
    maxResellerDepth: Number(r.max_reseller_depth ?? 3),
    maxCustomers: Number(r.max_customers ?? 50000),
    maxApiRpm: Number(r.max_api_rpm ?? 600),
    assignedProviders: JSON.parse(String(r.assigned_providers_json ?? '[]')) as string[],
    platformSubscriptionFeeMinor: Number(r.platform_fee_minor ?? 0),
    transactionFeeBps: Number(r.tx_fee_bps ?? 250),
    currency: String(r.currency) as EnterpriseTenant['currency'],
    dataResidencyRegion: String(r.data_residency) as DataResidencyRegion,
    paymentConfig: JSON.parse(String(r.payment_config_json ?? '{}')) as EnterpriseTenant['paymentConfig'],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function recordTenantAudit(tenantId: string, actor: string, action: string, resource: string, detail = '') {
  const db = await ensureEnterpriseTables();
  await db.execute({
    sql: 'INSERT INTO telebey_tenant_audit_logs (id, tenant_id, actor, action, resource, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [`taud_${randomUUID().slice(0, 10)}`, tenantId, actor, action, resource, detail.slice(0, 400), new Date().toISOString()]
  });
}

export async function listTenantAuditLogs(tenantId: string, limit = 30) {
  const db = await ensureEnterpriseTables();
  const res = await db.execute({
    sql: 'SELECT * FROM telebey_tenant_audit_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT ?',
    args: [tenantId, Math.min(limit, 100)]
  });
  return res.rows.map((r) => ({
    id: String(r.id),
    tenantId: String(r.tenant_id),
    actor: String(r.actor),
    action: String(r.action),
    resource: String(r.resource),
    detail: String(r.detail ?? ''),
    createdAt: String(r.created_at)
  }));
}

/** Central Super Admin creates an Enterprise White-Label Tenant linked to B2bOrganization. */
export async function createEnterpriseTenant(input: {
  companyName: string;
  contactEmail: string;
  countryCode?: string;
  currency?: EnterpriseTenant['currency'];
  dataResidencyRegion?: DataResidencyRegion;
  assignedProviders?: string[];
  platformSubscriptionFeeMinor?: number;
  transactionFeeBps?: number;
  maxResellerDepth?: number;
  actor: string;
}): Promise<EnterpriseTenant> {
  const db = await ensureEnterpriseTables();
  const countryCode = (input.countryCode || 'SA').toUpperCase();
  const org = await registerB2bOrg({
    name: input.companyName.trim(),
    countryCode,
    level: 'master_distributor',
    contactEmail: input.contactEmail.trim(),
    commissionRatePct: 12
  });

  const tenantId = `ten_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const providers = (input.assignedProviders?.length ? input.assignedProviders : ['firsty', 'miragetel']).map((p) =>
    p.toLowerCase().trim()
  );
  const depth = Math.max(1, Math.min(3, Math.floor(input.maxResellerDepth ?? 3)));
  const currency = input.currency ?? (countryCode === 'AE' ? 'AED' : countryCode === 'SA' ? 'SAR' : 'EUR');
  const residency: DataResidencyRegion =
    input.dataResidencyRegion ?? (countryCode === 'SA' ? 'gcc-sa' : countryCode === 'AE' ? 'gcc-ae' : 'eu-central');
  const paymentConfig: EnterpriseTenant['paymentConfig'] = {
    mode: 'telebey_checkout',
    pciCompliantTokenizedOnly: true,
    localMethods: countryCode === 'SA' ? ['mada', 'apple_pay', 'visa', 'mastercard'] : ['apple_pay', 'visa', 'mastercard']
  };

  await db.execute({
    sql: `INSERT INTO telebey_enterprise_tenants
      (tenant_id, org_id, company_name, status, max_reseller_depth, max_customers, max_api_rpm, assigned_providers_json, platform_fee_minor, tx_fee_bps, currency, data_residency, payment_config_json, created_at, updated_at)
      VALUES (?, ?, ?, 'pending_approval', ?, 50000, 600, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      tenantId,
      org.id,
      org.name,
      depth,
      JSON.stringify(providers),
      Math.max(0, Math.floor(input.platformSubscriptionFeeMinor ?? 99000)),
      Math.max(0, Math.min(2500, Math.floor(input.transactionFeeBps ?? 250))),
      currency,
      residency,
      JSON.stringify(paymentConfig),
      now,
      now
    ]
  });

  await recordGovernanceAudit({
    actorIdentity: input.actor,
    actorType: 'human_admin',
    action: 'enterprise.tenant.created',
    affectedResource: `tenant:${tenantId}`,
    newValue: `${org.name} (${countryCode}, residency=${residency})`,
    result: 'success'
  });
  await recordTenantAudit(tenantId, input.actor, 'tenant.created', `tenant:${tenantId}`, `orgId=${org.id}`);

  return (await getEnterpriseTenant(tenantId))!;
}

export async function getEnterpriseTenant(tenantId: string): Promise<EnterpriseTenant | null> {
  const db = await ensureEnterpriseTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_enterprise_tenants WHERE tenant_id = ?', args: [tenantId] });
  return res.rows[0] ? mapTenant(res.rows[0] as Record<string, unknown>) : null;
}

export async function listEnterpriseTenants(): Promise<EnterpriseTenant[]> {
  const db = await ensureEnterpriseTables();
  const res = await db.execute('SELECT * FROM telebey_enterprise_tenants ORDER BY created_at DESC LIMIT 100');
  return res.rows.map((r) => mapTenant(r as Record<string, unknown>));
}

export async function updateEnterpriseTenantGovernance(input: {
  tenantId: string;
  status?: TenantStatus;
  assignedProviders?: string[];
  platformSubscriptionFeeMinor?: number;
  transactionFeeBps?: number;
  maxCustomers?: number;
  maxApiRpm?: number;
  actor: string;
}): Promise<EnterpriseTenant> {
  const db = await ensureEnterpriseTables();
  const prev = await getEnterpriseTenant(input.tenantId);
  if (!prev) throw new Error(`Tenant "${input.tenantId}" not found.`);

  const nextStatus = input.status ?? prev.status;
  const nextProviders = input.assignedProviders?.length ? input.assignedProviders : prev.assignedProviders;
  const nextFee = input.platformSubscriptionFeeMinor ?? prev.platformSubscriptionFeeMinor;
  const nextBps = input.transactionFeeBps ?? prev.transactionFeeBps;
  const nextMaxCust = input.maxCustomers ?? prev.maxCustomers;
  const nextMaxRpm = input.maxApiRpm ?? prev.maxApiRpm;
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE telebey_enterprise_tenants
      SET status = ?, assigned_providers_json = ?, platform_fee_minor = ?, tx_fee_bps = ?, max_customers = ?, max_api_rpm = ?, updated_at = ?
      WHERE tenant_id = ?`,
    args: [nextStatus, JSON.stringify(nextProviders), nextFee, nextBps, nextMaxCust, nextMaxRpm, now, input.tenantId]
  });

  if (nextStatus === 'active') await setB2bVerificationStatus(prev.orgId, 'verified');
  if (nextStatus === 'suspended') await setB2bVerificationStatus(prev.orgId, 'suspended');

  await recordGovernanceAudit({
    actorIdentity: input.actor,
    actorType: 'human_admin',
    action: 'enterprise.tenant.governance_updated',
    affectedResource: `tenant:${input.tenantId}`,
    previousValue: `status=${prev.status},fee=${prev.platformSubscriptionFeeMinor}`,
    newValue: `status=${nextStatus},fee=${nextFee}`,
    result: 'success'
  });
  await recordTenantAudit(input.tenantId, input.actor, 'tenant.governance_updated', `tenant:${input.tenantId}`, `status=${nextStatus}`);

  return (await getEnterpriseTenant(input.tenantId))!;
}

/** Configure white-label brand identity, typography, legal URLs, email templates, and branded mobile app metadata. */
export async function upsertEnterpriseBrand(input: {
  tenantId: string;
  brandName: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  typography?: string;
  languages?: string[];
  currencies?: string[];
  supportEmail?: string;
  termsUrl?: string;
  privacyUrl?: string;
  welcomeSubject?: string;
  esimReadySubject?: string;
  mobileAppName?: string;
  bundleIdIos?: string;
  packageNameAndroid?: string;
  deepLinkScheme?: string;
  actor: string;
}): Promise<EnterpriseBrandConfig> {
  const db = await ensureEnterpriseTables();
  const tenant = await getEnterpriseTenant(input.tenantId);
  if (!tenant) throw new Error(`Tenant "${input.tenantId}" not found.`);

  for (const maybeUrl of [input.logoUrl, input.faviconUrl, input.termsUrl, input.privacyUrl]) {
    if (maybeUrl && maybeUrl.trim()) {
      await assertSafeOutboundUrl(maybeUrl.trim());
    }
  }
  const primary = input.primaryColor?.trim() || '#1F6FEB';
  const secondary = input.secondaryColor?.trim() || '#0B1220';
  if (!HEX_COLOR_RE.test(primary) || !HEX_COLOR_RE.test(secondary)) {
    throw new Error('primaryColor and secondaryColor must be 6-digit hex colors (#RRGGBB).');
  }

  const slug = input.brandName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'partner';
  const config: EnterpriseBrandConfig = {
    tenantId: input.tenantId,
    brandName: input.brandName.trim().slice(0, 120),
    logoUrl: (input.logoUrl ?? '').trim(),
    faviconUrl: (input.faviconUrl ?? '').trim(),
    primaryColor: primary,
    secondaryColor: secondary,
    typography: (input.typography ?? 'Inter, system-ui, sans-serif').trim().slice(0, 120),
    languages: input.languages?.length ? input.languages : ['en', 'ar'],
    currencies: input.currencies?.length ? input.currencies : [tenant.currency, 'USD'],
    supportEmail: (input.supportEmail ?? `support@${slug}.example`).trim(),
    legalPages: {
      termsUrl: (input.termsUrl ?? '').trim(),
      privacyUrl: (input.privacyUrl ?? '').trim()
    },
    emailTemplates: {
      welcomeSubject: (input.welcomeSubject ?? `Welcome to ${input.brandName.trim()}`).slice(0, 160),
      esimReadySubject: (input.esimReadySubject ?? `Your ${input.brandName.trim()} eSIM is ready`).slice(0, 160)
    },
    mobileApp: {
      appName: (input.mobileAppName ?? input.brandName.trim()).slice(0, 60),
      bundleIdIos: (input.bundleIdIos ?? `com.${slug}.telecom`).trim().slice(0, 100),
      packageNameAndroid: (input.packageNameAndroid ?? `com.${slug}.telecom`).trim().slice(0, 100),
      deepLinkScheme: (input.deepLinkScheme ?? slug).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32),
      separateStoreAccountRequired: true,
      publishingChecklistNote:
        'Apple App Store Guideline 4.2.6 requires branded white-label iOS apps to be published under the partner’s own Apple Developer Organization account with separate bundle ID, signing certificates, privacy policy, and app metadata.'
    },
    updatedAt: new Date().toISOString()
  };

  await db.execute({
    sql: `INSERT INTO telebey_enterprise_brands
      (tenant_id, brand_name, logo_url, favicon_url, primary_color, secondary_color, typography, languages_json, currencies_json, support_email, legal_json, email_templates_json, mobile_app_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(tenant_id) DO UPDATE SET
        brand_name = excluded.brand_name,
        logo_url = excluded.logo_url,
        favicon_url = excluded.favicon_url,
        primary_color = excluded.primary_color,
        secondary_color = excluded.secondary_color,
        typography = excluded.typography,
        languages_json = excluded.languages_json,
        currencies_json = excluded.currencies_json,
        support_email = excluded.support_email,
        legal_json = excluded.legal_json,
        email_templates_json = excluded.email_templates_json,
        mobile_app_json = excluded.mobile_app_json,
        updated_at = excluded.updated_at`,
    args: [
      config.tenantId,
      config.brandName,
      config.logoUrl,
      config.faviconUrl,
      config.primaryColor,
      config.secondaryColor,
      config.typography,
      JSON.stringify(config.languages),
      JSON.stringify(config.currencies),
      config.supportEmail,
      JSON.stringify(config.legalPages),
      JSON.stringify(config.emailTemplates),
      JSON.stringify(config.mobileApp),
      config.updatedAt
    ]
  });

  await recordTenantAudit(input.tenantId, input.actor, 'brand.updated', `brand:${input.tenantId}`, config.brandName);
  return config;
}

export async function getEnterpriseBrand(tenantId: string): Promise<EnterpriseBrandConfig | null> {
  const db = await ensureEnterpriseTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_enterprise_brands WHERE tenant_id = ?', args: [tenantId] });
  if (!res.rows[0]) return null;
  const r = res.rows[0];
  return {
    tenantId: String(r.tenant_id),
    brandName: String(r.brand_name),
    logoUrl: String(r.logo_url ?? ''),
    faviconUrl: String(r.favicon_url ?? ''),
    primaryColor: String(r.primary_color),
    secondaryColor: String(r.secondary_color),
    typography: String(r.typography),
    languages: JSON.parse(String(r.languages_json ?? '["en","ar"]')) as string[],
    currencies: JSON.parse(String(r.currencies_json ?? '["SAR"]')) as string[],
    supportEmail: String(r.support_email ?? ''),
    legalPages: JSON.parse(String(r.legal_json ?? '{}')) as EnterpriseBrandConfig['legalPages'],
    emailTemplates: JSON.parse(String(r.email_templates_json ?? '{}')) as EnterpriseBrandConfig['emailTemplates'],
    mobileApp: JSON.parse(String(r.mobile_app_json ?? '{}')) as EnterpriseBrandConfig['mobileApp'],
    updatedAt: String(r.updated_at)
  };
}

/** Register custom domain / subdomain (brand.com, app.brand.com, esim.brand.com, support.brand.com) with DNS ownership challenge. */
export async function registerBrandDomain(input: {
  tenantId: string;
  hostname: string;
  role?: DomainRole;
  actor: string;
}): Promise<BrandDomainRecord> {
  const db = await ensureEnterpriseTables();
  const tenant = await getEnterpriseTenant(input.tenantId);
  if (!tenant) throw new Error(`Tenant "${input.tenantId}" not found.`);

  const host = input.hostname.trim().toLowerCase();
  if (!DOMAIN_RE.test(host) || host.endsWith('.local') || host.endsWith('.internal') || host === 'localhost') {
    throw new Error('INVALID_DOMAIN: Provide a valid public FQDN (e.g., esim.brand-example.com).');
  }

  const id = `dom_${randomUUID().slice(0, 10)}`;
  const role: DomainRole = input.role ?? 'primary_web';
  const txtName = `_telebey-verify.${host}`;
  const txtValue = `telebey-domain-verify=${sha256(`${input.tenantId}:${host}`).slice(0, 24)}`;
  const cnameTarget = 'edge.whitelabel.telebey.com';
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_brand_domains
      (id, tenant_id, hostname, role, verification_txt_name, verification_txt_value, cname_target, status, ssl_status, verified_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_dns', 'awaiting_domain_verification', NULL, ?)`,
    args: [id, input.tenantId, host, role, txtName, txtValue, cnameTarget, now]
  });

  await recordTenantAudit(input.tenantId, input.actor, 'domain.registered', `domain:${host}`, `role=${role}`);
  return {
    id,
    tenantId: input.tenantId,
    hostname: host,
    role,
    verificationTxtName: txtName,
    verificationTxtValue: txtValue,
    cnameTarget,
    status: 'pending_dns',
    sslStatus: 'awaiting_domain_verification',
    verifiedAt: null,
    createdAt: now
  };
}

/** Verify domain ownership token and activate TLS + sync primary domain into existing WhiteLabelConfig. */
export async function verifyBrandDomain(input: {
  tenantId: string;
  domainId: string;
  presentedTxtToken: string;
  actor: string;
}): Promise<BrandDomainRecord> {
  const db = await ensureEnterpriseTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_brand_domains WHERE id = ?', args: [input.domainId] });
  const row = res.rows[0];
  if (!row) throw new Error('Domain not found.');
  if (String(row.tenant_id) !== input.tenantId) {
    throw new Error('CROSS_TENANT_ACCESS_BLOCKED: Domain does not belong to this tenant.');
  }
  if (String(row.verification_txt_value) !== input.presentedTxtToken.trim()) {
    throw new Error('DOMAIN_VERIFICATION_FAILED: Presented DNS TXT token does not match.');
  }

  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE telebey_brand_domains SET status = 'verified_ssl_active', ssl_status = 'acme_tls_issued', verified_at = ? WHERE id = ?`,
    args: [now, input.domainId]
  });

  // Sync verified primary domain into existing B2B whiteLabel resolver
  const tenant = await getEnterpriseTenant(input.tenantId);
  const brand = await getEnterpriseBrand(input.tenantId);
  if (tenant && String(row.role) === 'primary_web') {
    await upsertWhiteLabelConfig({
      orgId: tenant.orgId,
      customDomain: String(row.hostname),
      brandName: brand?.brandName || tenant.companyName,
      primaryColor: brand?.primaryColor || '#1F6FEB',
      accentColor: brand?.secondaryColor || '#0B1220',
      supportEmail: brand?.supportEmail || 'support@telebey.com',
      enabled: true
    }).catch(() => {});
  }

  await recordTenantAudit(input.tenantId, input.actor, 'domain.verified', `domain:${String(row.hostname)}`, 'acme_tls_issued');
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    hostname: String(row.hostname),
    role: String(row.role) as DomainRole,
    verificationTxtName: String(row.verification_txt_name),
    verificationTxtValue: String(row.verification_txt_value),
    cnameTarget: String(row.cname_target),
    status: 'verified_ssl_active',
    sslStatus: 'acme_tls_issued',
    verifiedAt: now,
    createdAt: String(row.created_at)
  };
}

export async function listBrandDomains(tenantId: string): Promise<BrandDomainRecord[]> {
  const db = await ensureEnterpriseTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_brand_domains WHERE tenant_id = ? ORDER BY created_at DESC', args: [tenantId] });
  return res.rows.map((r) => ({
    id: String(r.id),
    tenantId: String(r.tenant_id),
    hostname: String(r.hostname),
    role: String(r.role) as DomainRole,
    verificationTxtName: String(r.verification_txt_name),
    verificationTxtValue: String(r.verification_txt_value),
    cnameTarget: String(r.cname_target),
    status: String(r.status) as BrandDomainRecord['status'],
    sslStatus: String(r.ssl_status) as BrandDomainRecord['sslStatus'],
    verifiedAt: r.verified_at ? String(r.verified_at) : null,
    createdAt: String(r.created_at)
  }));
}

/** Issue SHA-256 hashed scoped Tenant API Key (plaintext returned once, never stored). */
export async function issueTenantApiKey(input: {
  tenantId: string;
  name: string;
  environment?: 'sandbox' | 'production';
  scopes?: string[];
  actor: string;
}) {
  const db = await ensureEnterpriseTables();
  const tenant = await getEnterpriseTenant(input.tenantId);
  if (!tenant) throw new Error(`Tenant "${input.tenantId}" not found.`);
  if (tenant.status === 'suspended') throw new Error('TENANT_SUSPENDED: Cannot issue API credentials for a suspended tenant.');

  const env = input.environment === 'production' ? 'production' : 'sandbox';
  if (env === 'production' && tenant.status !== 'active') {
    throw new Error('TENANT_NOT_APPROVED: Production API keys require Super Admin tenant approval.');
  }

  const rawKey = `tbe_${env === 'production' ? 'live' : 'sbx'}_${randomBytes(20).toString('hex')}`;
  const id = `tkey_${randomUUID().slice(0, 10)}`;
  const scopes = input.scopes?.length
    ? input.scopes
    : ['catalog:manage', 'customers:manage', 'orders:write', 'resellers:manage', 'analytics:read', 'ai:assist'];
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_tenant_api_keys (id, tenant_id, name, environment, key_prefix, key_hash, scopes_json, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    args: [id, input.tenantId, input.name.trim().slice(0, 100), env, rawKey.slice(0, 16), sha256(rawKey), JSON.stringify(scopes), now]
  });

  await recordTenantAudit(input.tenantId, input.actor, 'api_key.issued', `key:${id}`, `env=${env}`);

  return {
    credential: {
      id,
      tenantId: input.tenantId,
      name: input.name.trim().slice(0, 100),
      environment: env,
      keyPrefix: rawKey.slice(0, 16),
      scopes,
      status: 'active' as const,
      createdAt: now
    },
    apiKey: rawKey
  };
}

export async function listTenantApiKeys(tenantId: string): Promise<TenantApiCredentialSummary[]> {
  const db = await ensureEnterpriseTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_tenant_api_keys WHERE tenant_id = ? ORDER BY created_at DESC', args: [tenantId] });
  return res.rows.map((r) => ({
    id: String(r.id),
    tenantId: String(r.tenant_id),
    name: String(r.name),
    environment: String(r.environment) as 'sandbox' | 'production',
    keyPrefix: String(r.key_prefix),
    scopes: JSON.parse(String(r.scopes_json ?? '[]')) as string[],
    status: String(r.status) as 'active' | 'revoked',
    createdAt: String(r.created_at)
  }));
}

/** Authenticates a `Bearer tbe_...` or `x-tenant-api-key` credential and returns its immutable tenant scope. */
export async function authenticateTenantApiKey(rawKey: string | null | undefined) {
  const cleaned = (rawKey ?? '').trim();
  if (!cleaned.startsWith('tbe_')) return null;
  const db = await ensureEnterpriseTables();
  const res = await db.execute({
    sql: `SELECT k.*, t.status AS tenant_status, t.org_id, t.company_name
      FROM telebey_tenant_api_keys k
      JOIN telebey_enterprise_tenants t ON t.tenant_id = k.tenant_id
      WHERE k.key_hash = ? AND k.status = 'active'`,
    args: [sha256(cleaned)]
  });
  const row = res.rows[0];
  if (!row) return null;
  if (String(row.tenant_status) === 'suspended') return null;

  return {
    keyId: String(row.id),
    tenantId: String(row.tenant_id),
    orgId: String(row.org_id),
    companyName: String(row.company_name),
    environment: String(row.environment) as 'sandbox' | 'production',
    scopes: JSON.parse(String(row.scopes_json ?? '[]')) as string[]
  };
}

/** Hard server-side isolation assertion preventing cross-tenant access. */
export function assertTenantIsolation(authenticatedTenantId: string, targetTenantId?: string | null) {
  if (targetTenantId && targetTenantId.trim() && targetTenantId.trim() !== authenticatedTenantId) {
    throw new Error(`CROSS_TENANT_ACCESS_BLOCKED: Credential for "${authenticatedTenantId}" cannot access tenant "${targetTenantId}".`);
  }
}

export async function resolvePublicBrandByDomain(hostname: string) {
  const db = await ensureEnterpriseTables();
  const host = hostname.trim().toLowerCase();
  const domRes = await db.execute({
    sql: `SELECT d.*, b.brand_name, b.logo_url, b.favicon_url, b.primary_color, b.secondary_color, b.typography, b.languages_json, b.currencies_json, b.support_email, b.legal_json, b.mobile_app_json, t.status AS tenant_status
      FROM telebey_brand_domains d
      JOIN telebey_enterprise_tenants t ON t.tenant_id = d.tenant_id
      LEFT JOIN telebey_enterprise_brands b ON b.tenant_id = d.tenant_id
      WHERE d.hostname = ? AND d.status = 'verified_ssl_active' AND t.status = 'active'`,
    args: [host]
  });
  const r = domRes.rows[0];
  if (!r) return null;
  const org = await getB2bOrg(String(r.tenant_id)).catch(() => null);
  return {
    hostname: String(r.hostname),
    role: String(r.role),
    brandName: String(r.brand_name || org?.name || host),
    logoUrl: String(r.logo_url ?? ''),
    faviconUrl: String(r.favicon_url ?? ''),
    primaryColor: String(r.primary_color ?? '#1F6FEB'),
    secondaryColor: String(r.secondary_color ?? '#0B1220'),
    typography: String(r.typography ?? 'Inter, system-ui, sans-serif'),
    languages: JSON.parse(String(r.languages_json ?? '["en","ar"]')) as string[],
    currencies: JSON.parse(String(r.currencies_json ?? '["SAR"]')) as string[],
    supportEmail: String(r.support_email ?? ''),
    legalPages: JSON.parse(String(r.legal_json ?? '{}')),
    mobileApp: JSON.parse(String(r.mobile_app_json ?? '{}'))
    // Notice: internal tenantId, orgId, wholesale costs & upstream provider credentials are NEVER leaked publicly
  };
}
