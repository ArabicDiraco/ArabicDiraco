import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { SupportedCurrency } from '../finance/multiCurrency';
import { assertSafeOutboundUrl } from '../ssrf';
import { recordGovernanceAudit } from '../superadmin/governance';
import { getDb } from '../telebeyStore';

/**
 * Global Telecom Marketplace & Wholesale Exchange Core (Next Level 13 — Sections 1–4).
 *
 * Feature-flagged via `TELEBEY_MARKETPLACE_ENABLED` (default enabled unless `'false'`).
 * Enforces strict supplier verification before publishing, coverage honesty,
 * price versioning with audit trails, and zero supplier secret exposure.
 */

export function isMarketplaceEnabled(): boolean {
  return (process.env.TELEBEY_MARKETPLACE_ENABLED ?? 'true').trim().toLowerCase() !== 'false';
}

export type SupplierCategory =
  | 'mno'
  | 'mvno'
  | 'esim_provider'
  | 'roaming_provider'
  | 'aggregator'
  | 'sms_provider'
  | 'voice_provider'
  | 'data_provider'
  | 'iot_provider'
  | 'satellite_provider'
  | 'enterprise_provider';

export type SupplierStatus = 'pending_verification' | 'verified' | 'rejected' | 'suspended';

export type ProductCategoryGroup = 'esim' | 'mobile_connectivity' | 'roaming' | 'enterprise_iot' | 'messaging';

export type CommercialModel =
  | 'wholesale'
  | 'pay_as_you_go'
  | 'prepaid'
  | 'monthly_commitment'
  | 'volume_tiered'
  | 'enterprise_contract'
  | 'custom_negotiated';

export interface MarketplaceSupplier {
  id: string;
  companyName: string;
  category: SupplierCategory;
  contactEmail: string;
  licenseRef: string;
  businessDocRef: string;
  supportedCountries: string[];
  apiBaseUrl: string;
  webhookUrl: string;
  docsUrl: string;
  status: SupplierStatus;
  uptimePct: number;
  activationSuccessPct: number;
  avgLatencyMs: number;
  reliabilityScore: number;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceProduct {
  id: string;
  supplierId: string;
  supplierName: string;
  categoryGroup: ProductCategoryGroup;
  subcategory: string;
  name: string;
  countryCoverage: string[];
  networkCoverage: string[];
  technologies: string[];
  dataAllowanceMb: number;
  validityDays: number;
  speedLimitMbps: number | null;
  fairUsagePolicy: string;
  wholesalePriceMinor: number;
  currency: SupportedCurrency;
  minOrderQty: number;
  availableUnits: number;
  activationMethod: 'lpa_esim' | 'physical_sim' | 'api_instant' | 'smpp_sms' | 'sip_voice';
  commercialModels: CommercialModel[];
  contractRestrictions: string;
  priceVersion: number;
  available: boolean;
  updatedAt: string;
}

let ready: Promise<unknown> | null = null;

export async function ensureMarketplaceTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_mkt_suppliers (
          id TEXT PRIMARY KEY,
          company_name TEXT NOT NULL,
          category TEXT NOT NULL,
          contact_email TEXT NOT NULL,
          license_ref TEXT NOT NULL DEFAULT '',
          business_doc_ref TEXT NOT NULL DEFAULT '',
          supported_countries_json TEXT NOT NULL DEFAULT '[]',
          api_base_url TEXT NOT NULL DEFAULT '',
          webhook_url TEXT NOT NULL DEFAULT '',
          docs_url TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending_verification',
          uptime_pct REAL NOT NULL DEFAULT 99.5,
          activation_success_pct REAL NOT NULL DEFAULT 98.5,
          avg_latency_ms INTEGER NOT NULL DEFAULT 180,
          reliability_score REAL NOT NULL DEFAULT 92.0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_mkt_supplier_keys (
          id TEXT PRIMARY KEY,
          supplier_id TEXT NOT NULL,
          name TEXT NOT NULL,
          key_prefix TEXT NOT NULL,
          key_hash TEXT NOT NULL UNIQUE,
          status TEXT NOT NULL DEFAULT 'active',
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_mkt_products (
          id TEXT PRIMARY KEY,
          supplier_id TEXT NOT NULL,
          category_group TEXT NOT NULL,
          subcategory TEXT NOT NULL,
          name TEXT NOT NULL,
          country_coverage_json TEXT NOT NULL,
          network_coverage_json TEXT NOT NULL,
          technologies_json TEXT NOT NULL,
          data_allowance_mb INTEGER NOT NULL DEFAULT 0,
          validity_days INTEGER NOT NULL DEFAULT 30,
          speed_limit_mbps INTEGER,
          fair_usage_policy TEXT NOT NULL DEFAULT '',
          wholesale_price_minor INTEGER NOT NULL,
          currency TEXT NOT NULL DEFAULT 'EUR',
          min_order_qty INTEGER NOT NULL DEFAULT 1,
          available_units INTEGER NOT NULL DEFAULT 10000,
          activation_method TEXT NOT NULL DEFAULT 'lpa_esim',
          commercial_models_json TEXT NOT NULL DEFAULT '["wholesale"]',
          contract_restrictions TEXT NOT NULL DEFAULT '',
          price_version INTEGER NOT NULL DEFAULT 1,
          available INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_mkt_price_history (
          id TEXT PRIMARY KEY,
          product_id TEXT NOT NULL,
          supplier_id TEXT NOT NULL,
          version INTEGER NOT NULL,
          previous_price_minor INTEGER NOT NULL,
          new_price_minor INTEGER NOT NULL,
          currency TEXT NOT NULL,
          reason TEXT NOT NULL DEFAULT '',
          actor TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_mkt_orders (
          id TEXT PRIMARY KEY,
          idempotency_key TEXT NOT NULL UNIQUE,
          buyer_id TEXT NOT NULL,
          buyer_type TEXT NOT NULL DEFAULT 'enterprise',
          supplier_id TEXT NOT NULL,
          product_id TEXT NOT NULL,
          quantity INTEGER NOT NULL,
          commercial_model TEXT NOT NULL DEFAULT 'wholesale',
          currency TEXT NOT NULL,
          supplier_wholesale_total_minor INTEGER NOT NULL,
          platform_margin_minor INTEGER NOT NULL,
          buyer_total_minor INTEGER NOT NULL,
          tax_minor INTEGER NOT NULL DEFAULT 0,
          payment_status TEXT NOT NULL DEFAULT 'pending',
          provisioning_status TEXT NOT NULL DEFAULT 'awaiting_payment',
          routing_policy TEXT NOT NULL DEFAULT 'lowest_cost',
          settlement_journal_id TEXT,
          refunded_minor INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_mkt_products_supplier ON telebey_mkt_products (supplier_id)',
        'CREATE INDEX IF NOT EXISTS idx_mkt_orders_buyer ON telebey_mkt_orders (buyer_id, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_mkt_orders_supplier ON telebey_mkt_orders (supplier_id, created_at DESC)'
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

function mapSupplier(r: Record<string, unknown>): MarketplaceSupplier {
  return {
    id: String(r.id),
    companyName: String(r.company_name),
    category: String(r.category) as SupplierCategory,
    contactEmail: String(r.contact_email),
    licenseRef: String(r.license_ref ?? ''),
    businessDocRef: String(r.business_doc_ref ?? ''),
    supportedCountries: JSON.parse(String(r.supported_countries_json ?? '[]')) as string[],
    apiBaseUrl: String(r.api_base_url ?? ''),
    webhookUrl: String(r.webhook_url ?? ''),
    docsUrl: String(r.docs_url ?? ''),
    status: String(r.status) as SupplierStatus,
    uptimePct: Number(r.uptime_pct ?? 99.5),
    activationSuccessPct: Number(r.activation_success_pct ?? 98.5),
    avgLatencyMs: Number(r.avg_latency_ms ?? 180),
    reliabilityScore: Number(r.reliability_score ?? 92.0),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

/** Supplier Onboarding — ALWAYS begins as `pending_verification`; never auto-activates unverified providers. */
export async function registerMarketplaceSupplier(input: {
  companyName: string;
  category: SupplierCategory;
  contactEmail: string;
  licenseRef?: string;
  businessDocRef?: string;
  supportedCountries: string[];
  apiBaseUrl?: string;
  webhookUrl?: string;
  docsUrl?: string;
  uptimePct?: number;
  activationSuccessPct?: number;
  avgLatencyMs?: number;
  actor: string;
}): Promise<MarketplaceSupplier> {
  const db = await ensureMarketplaceTables();
  for (const maybeUrl of [input.apiBaseUrl, input.webhookUrl, input.docsUrl]) {
    if (maybeUrl && maybeUrl.trim()) await assertSafeOutboundUrl(maybeUrl.trim());
  }

  const countries = Array.from(
    new Set((input.supportedCountries ?? []).map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{2,4}$/.test(c)))
  );
  if (countries.length === 0) throw new Error('supportedCountries must include at least one valid country/region code.');

  const id = `sup_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const uptime = Math.max(80, Math.min(100, Number(input.uptimePct ?? 99.5)));
  const actRate = Math.max(70, Math.min(100, Number(input.activationSuccessPct ?? 98.5)));
  const latency = Math.max(20, Math.min(5000, Math.floor(input.avgLatencyMs ?? 180)));
  const reliability = Number(((uptime * 0.45 + actRate * 0.45 + Math.max(0, 100 - latency / 20) * 0.1)).toFixed(2));

  await db.execute({
    sql: `INSERT INTO telebey_mkt_suppliers
      (id, company_name, category, contact_email, license_ref, business_doc_ref, supported_countries_json, api_base_url, webhook_url, docs_url, status, uptime_pct, activation_success_pct, avg_latency_ms, reliability_score, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_verification', ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.companyName.trim().slice(0, 140),
      input.category,
      input.contactEmail.trim().toLowerCase(),
      (input.licenseRef ?? '').trim().slice(0, 120),
      (input.businessDocRef ?? '').trim().slice(0, 200),
      JSON.stringify(countries),
      (input.apiBaseUrl ?? '').trim(),
      (input.webhookUrl ?? '').trim(),
      (input.docsUrl ?? '').trim(),
      uptime,
      actRate,
      latency,
      reliability,
      now,
      now
    ]
  });

  await recordGovernanceAudit({
    actorIdentity: input.actor,
    actorType: 'human_admin',
    action: 'marketplace.supplier.registered',
    affectedResource: `supplier:${id}`,
    newValue: `${input.companyName} (${input.category}, pending_verification)`,
    result: 'success'
  });

  return (await getMarketplaceSupplier(id))!;
}

export async function getMarketplaceSupplier(id: string): Promise<MarketplaceSupplier | null> {
  const db = await ensureMarketplaceTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_mkt_suppliers WHERE id = ?', args: [id] });
  return res.rows[0] ? mapSupplier(res.rows[0] as Record<string, unknown>) : null;
}

export async function listMarketplaceSuppliers(status?: SupplierStatus): Promise<MarketplaceSupplier[]> {
  const db = await ensureMarketplaceTables();
  const res = status
    ? await db.execute({ sql: 'SELECT * FROM telebey_mkt_suppliers WHERE status = ? ORDER BY reliability_score DESC', args: [status] })
    : await db.execute('SELECT * FROM telebey_mkt_suppliers ORDER BY created_at DESC LIMIT 100');
  return res.rows.map((r) => mapSupplier(r as Record<string, unknown>));
}

/** Human Super Admin approval/rejection/suspension of a supplier. */
export async function reviewMarketplaceSupplier(input: {
  supplierId: string;
  status: SupplierStatus;
  actor: string;
}): Promise<MarketplaceSupplier> {
  const db = await ensureMarketplaceTables();
  const prev = await getMarketplaceSupplier(input.supplierId);
  if (!prev) throw new Error(`Supplier "${input.supplierId}" not found.`);

  const now = new Date().toISOString();
  await db.execute({
    sql: 'UPDATE telebey_mkt_suppliers SET status = ?, updated_at = ? WHERE id = ?',
    args: [input.status, now, input.supplierId]
  });

  await recordGovernanceAudit({
    actorIdentity: input.actor,
    actorType: 'human_admin',
    action: 'marketplace.supplier.reviewed',
    affectedResource: `supplier:${input.supplierId}`,
    previousValue: prev.status,
    newValue: input.status,
    result: 'success'
  });
  return (await getMarketplaceSupplier(input.supplierId))!;
}

export async function issueSupplierApiKey(input: { supplierId: string; name: string; actor: string }) {
  const db = await ensureMarketplaceTables();
  const sup = await getMarketplaceSupplier(input.supplierId);
  if (!sup) throw new Error(`Supplier "${input.supplierId}" not found.`);
  if (sup.status !== 'verified') {
    throw new Error('SUPPLIER_NOT_VERIFIED: Only verified suppliers can receive active Supplier API credentials.');
  }

  const rawKey = `tbsup_${randomBytes(20).toString('hex')}`;
  const id = `skey_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO telebey_mkt_supplier_keys (id, supplier_id, name, key_prefix, key_hash, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?)`,
    args: [id, input.supplierId, input.name.trim().slice(0, 100), rawKey.slice(0, 14), sha256(rawKey), now]
  });

  return { id, supplierId: input.supplierId, keyPrefix: rawKey.slice(0, 14), apiKey: rawKey, createdAt: now };
}

export async function authenticateSupplierApiKey(rawKey: string | null | undefined) {
  const cleaned = (rawKey ?? '').trim();
  if (!cleaned.startsWith('tbsup_')) return null;
  const db = await ensureMarketplaceTables();
  const res = await db.execute({
    sql: `SELECT k.*, s.company_name, s.status AS sup_status
      FROM telebey_mkt_supplier_keys k
      JOIN telebey_mkt_suppliers s ON s.id = k.supplier_id
      WHERE k.key_hash = ? AND k.status = 'active'`,
    args: [sha256(cleaned)]
  });
  const row = res.rows[0];
  if (!row || String(row.sup_status) !== 'verified') return null;
  return {
    keyId: String(row.id),
    supplierId: String(row.supplier_id),
    companyName: String(row.company_name)
  };
}

/** Publish a standardized wholesale product — strictly blocked for unverified suppliers or unverified country coverage. */
export async function publishMarketplaceProduct(input: {
  supplierId: string;
  categoryGroup: ProductCategoryGroup;
  subcategory: string;
  name: string;
  countryCoverage: string[];
  networkCoverage: string[];
  technologies: string[];
  dataAllowanceMb: number;
  validityDays: number;
  speedLimitMbps?: number | null;
  fairUsagePolicy?: string;
  wholesalePriceMinor: number;
  currency?: SupportedCurrency;
  minOrderQty?: number;
  availableUnits?: number;
  activationMethod?: MarketplaceProduct['activationMethod'];
  commercialModels?: CommercialModel[];
  contractRestrictions?: string;
  actor: string;
}): Promise<MarketplaceProduct> {
  const db = await ensureMarketplaceTables();
  const sup = await getMarketplaceSupplier(input.supplierId);
  if (!sup) throw new Error(`Supplier "${input.supplierId}" not found.`);
  if (sup.status !== 'verified') {
    throw new Error('SUPPLIER_NOT_VERIFIED: Unverified suppliers cannot publish marketplace products.');
  }

  const countries = Array.from(new Set(input.countryCoverage.map((c) => c.trim().toUpperCase()).filter(Boolean)));
  if (countries.length === 0) throw new Error('countryCoverage is required.');
  const unauthorizedCountries = countries.filter((c) => !sup.supportedCountries.includes(c) && !sup.supportedCountries.includes('INTL'));
  if (unauthorizedCountries.length > 0) {
    throw new Error(`UNVERIFIED_SUPPLIER_COVERAGE: Supplier is not verified for countries: ${unauthorizedCountries.join(', ')}.`);
  }

  const price = Math.floor(input.wholesalePriceMinor);
  if (price < 1) throw new Error('wholesalePriceMinor must be positive.');

  const id = `mprod_${randomUUID().slice(0, 10)}`;
  const currency: SupportedCurrency = input.currency ?? 'EUR';
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_mkt_products
      (id, supplier_id, category_group, subcategory, name, country_coverage_json, network_coverage_json, technologies_json, data_allowance_mb, validity_days, speed_limit_mbps, fair_usage_policy, wholesale_price_minor, currency, min_order_qty, available_units, activation_method, commercial_models_json, contract_restrictions, price_version, available, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
    args: [
      id,
      sup.id,
      input.categoryGroup,
      input.subcategory.trim().slice(0, 60),
      input.name.trim().slice(0, 140),
      JSON.stringify(countries),
      JSON.stringify(input.networkCoverage.slice(0, 20)),
      JSON.stringify(input.technologies.slice(0, 10)),
      Math.max(0, Math.floor(input.dataAllowanceMb)),
      Math.max(1, Math.floor(input.validityDays)),
      input.speedLimitMbps ?? null,
      (input.fairUsagePolicy ?? '').trim().slice(0, 300),
      price,
      currency,
      Math.max(1, Math.floor(input.minOrderQty ?? 1)),
      Math.max(0, Math.floor(input.availableUnits ?? 10000)),
      input.activationMethod ?? 'lpa_esim',
      JSON.stringify(input.commercialModels?.length ? input.commercialModels : ['wholesale', 'volume_tiered']),
      (input.contractRestrictions ?? '').trim().slice(0, 300),
      now
    ]
  });

  await db.execute({
    sql: `INSERT INTO telebey_mkt_price_history (id, product_id, supplier_id, version, previous_price_minor, new_price_minor, currency, reason, actor, created_at)
      VALUES (?, ?, ?, 1, 0, ?, ?, 'initial_publish', ?, ?)`,
    args: [`ph_${randomUUID().slice(0, 10)}`, id, sup.id, price, currency, input.actor, now]
  });

  return (await getMarketplaceProduct(id))!;
}

export async function updateMarketplaceProductPrice(input: {
  productId: string;
  supplierId: string;
  newWholesalePriceMinor: number;
  reason?: string;
  actor: string;
}) {
  const db = await ensureMarketplaceTables();
  const prod = await getMarketplaceProduct(input.productId);
  if (!prod) throw new Error('Product not found.');
  if (prod.supplierId !== input.supplierId) throw new Error('CROSS_SUPPLIER_ACCESS_BLOCKED: Product does not belong to this supplier.');

  const nextPrice = Math.floor(input.newWholesalePriceMinor);
  if (nextPrice < 1) throw new Error('newWholesalePriceMinor must be positive.');
  const nextVer = prod.priceVersion + 1;
  const now = new Date().toISOString();

  await db.batch(
    [
      {
        sql: 'UPDATE telebey_mkt_products SET wholesale_price_minor = ?, price_version = ?, updated_at = ? WHERE id = ?',
        args: [nextPrice, nextVer, now, prod.id]
      },
      {
        sql: `INSERT INTO telebey_mkt_price_history (id, product_id, supplier_id, version, previous_price_minor, new_price_minor, currency, reason, actor, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          `ph_${randomUUID().slice(0, 10)}`,
          prod.id,
          prod.supplierId,
          nextVer,
          prod.wholesalePriceMinor,
          nextPrice,
          prod.currency,
          (input.reason ?? 'supplier_rate_update').slice(0, 200),
          input.actor,
          now
        ]
      }
    ],
    'write'
  );

  return (await getMarketplaceProduct(prod.id))!;
}

export async function getMarketplaceProduct(id: string): Promise<MarketplaceProduct | null> {
  const db = await ensureMarketplaceTables();
  const res = await db.execute({
    sql: `SELECT p.*, s.company_name AS supplier_name
      FROM telebey_mkt_products p
      JOIN telebey_mkt_suppliers s ON s.id = p.supplier_id
      WHERE p.id = ?`,
    args: [id]
  });
  if (!res.rows[0]) return null;
  return mapProduct(res.rows[0] as Record<string, unknown>);
}

function mapProduct(r: Record<string, unknown>): MarketplaceProduct {
  return {
    id: String(r.id),
    supplierId: String(r.supplier_id),
    supplierName: String(r.supplier_name ?? ''),
    categoryGroup: String(r.category_group) as ProductCategoryGroup,
    subcategory: String(r.subcategory),
    name: String(r.name),
    countryCoverage: JSON.parse(String(r.country_coverage_json ?? '[]')) as string[],
    networkCoverage: JSON.parse(String(r.network_coverage_json ?? '[]')) as string[],
    technologies: JSON.parse(String(r.technologies_json ?? '[]')) as string[],
    dataAllowanceMb: Number(r.data_allowance_mb ?? 0),
    validityDays: Number(r.validity_days ?? 30),
    speedLimitMbps: r.speed_limit_mbps != null ? Number(r.speed_limit_mbps) : null,
    fairUsagePolicy: String(r.fair_usage_policy ?? ''),
    wholesalePriceMinor: Number(r.wholesale_price_minor),
    currency: String(r.currency) as SupportedCurrency,
    minOrderQty: Number(r.min_order_qty ?? 1),
    availableUnits: Number(r.available_units ?? 0),
    activationMethod: String(r.activation_method) as MarketplaceProduct['activationMethod'],
    commercialModels: JSON.parse(String(r.commercial_models_json ?? '["wholesale"]')) as CommercialModel[],
    contractRestrictions: String(r.contract_restrictions ?? ''),
    priceVersion: Number(r.price_version ?? 1),
    available: Boolean(r.available),
    updatedAt: String(r.updated_at)
  };
}

export async function searchMarketplaceProducts(opts: {
  country?: string | null;
  categoryGroup?: ProductCategoryGroup | null;
  supplierId?: string | null;
  includeConfidentialWholesale?: boolean;
}) {
  const db = await ensureMarketplaceTables();
  const res = await db.execute(
    `SELECT p.*, s.company_name AS supplier_name, s.status AS sup_status, s.reliability_score, s.uptime_pct, s.activation_success_pct, s.avg_latency_ms
     FROM telebey_mkt_products p
     JOIN telebey_mkt_suppliers s ON s.id = p.supplier_id
     WHERE s.status = 'verified' AND p.available = 1
     ORDER BY p.updated_at DESC LIMIT 200`
  );

  const country = opts.country?.trim().toUpperCase() || null;
  const rows = res.rows
    .map((r) => ({
      product: mapProduct(r as Record<string, unknown>),
      supplierMetrics: {
        reliabilityScore: Number(r.reliability_score ?? 92),
        uptimePct: Number(r.uptime_pct ?? 99.5),
        activationSuccessPct: Number(r.activation_success_pct ?? 98.5),
        avgLatencyMs: Number(r.avg_latency_ms ?? 180)
      }
    }))
    .filter(({ product }) => {
      if (opts.categoryGroup && product.categoryGroup !== opts.categoryGroup) return false;
      if (opts.supplierId && product.supplierId !== opts.supplierId) return false;
      if (country && !product.countryCoverage.includes(country) && !product.countryCoverage.includes('INTL')) return false;
      return true;
    })
    .map(({ product, supplierMetrics }) => {
      // Buyers see Telebey Buyer Offer Price (wholesale + 10% default platform margin), NOT raw supplier confidential cost!
      const buyerUnitOfferMinor = Math.round(product.wholesalePriceMinor * 1.1);
      return {
        id: product.id,
        supplierId: product.supplierId,
        supplierName: product.supplierName,
        categoryGroup: product.categoryGroup,
        subcategory: product.subcategory,
        name: product.name,
        countryCoverage: product.countryCoverage,
        networkCoverage: product.networkCoverage,
        technologies: product.technologies,
        dataAllowanceMb: product.dataAllowanceMb,
        validityDays: product.validityDays,
        speedLimitMbps: product.speedLimitMbps,
        fairUsagePolicy: product.fairUsagePolicy,
        currency: product.currency,
        buyerUnitOfferMinor,
        ...(opts.includeConfidentialWholesale ? { supplierWholesalePriceMinor: product.wholesalePriceMinor } : {}),
        minOrderQty: product.minOrderQty,
        availableUnits: product.availableUnits,
        activationMethod: product.activationMethod,
        commercialModels: product.commercialModels,
        priceVersion: product.priceVersion,
        supplierMetrics
      };
    });

  return rows;
}

export async function listPriceHistory(productId: string) {
  const db = await ensureMarketplaceTables();
  const res = await db.execute({
    sql: 'SELECT * FROM telebey_mkt_price_history WHERE product_id = ? ORDER BY version DESC LIMIT 30',
    args: [productId]
  });
  return res.rows.map((r) => ({
    id: String(r.id),
    productId: String(r.product_id),
    version: Number(r.version),
    previousPriceMinor: Number(r.previous_price_minor),
    newPriceMinor: Number(r.new_price_minor),
    currency: String(r.currency),
    reason: String(r.reason),
    actor: String(r.actor),
    createdAt: String(r.created_at)
  }));
}
