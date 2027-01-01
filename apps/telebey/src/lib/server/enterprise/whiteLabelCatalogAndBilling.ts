import { randomUUID } from 'node:crypto';
import { listB2bOrgs, registerB2bOrg } from '../b2b/resellerHierarchy';
import { postDoubleEntryJournal } from '../finance/doubleEntryLedger';
import { getPlan, getDb } from '../telebeyStore';
import {
  ensureEnterpriseTables,
  getEnterpriseBrand,
  getEnterpriseTenant,
  listBrandDomains,
  listTenantApiKeys,
  listTenantAuditLogs,
  recordTenantAudit
} from './tenantCore';

/**
 * White-Label Tenant Product Catalog, Reseller Network & Partner Billing (Next Level 12 — Sections 4–6, 10).
 *
 * Strictly isolates every tenant's products, margins, customers, and financial statements.
 * Never exposes Telebey's internal wholesale provider credentials to partners.
 */

export interface TenantProductRecord {
  id: string;
  tenantId: string;
  basePlanId: string;
  productType: 'esim' | 'physical_sim' | 'mobile_data' | 'voice' | 'sms' | 'roaming' | 'monthly_subscription' | 'prepaid';
  brandProductName: string;
  brandDescription: string;
  countryCoverage: string[];
  dataAllowanceMb: number;
  validityDays: number;
  currency: 'SAR' | 'AED' | 'EUR' | 'USD' | 'GBP';
  wholesaleCostMinor: number;
  retailPriceMinor: number;
  partnerMarginMinor: number;
  resellerMarginPct: number;
  assignedProviderId: string; // Logical ID only (no API keys/secrets)
  available: boolean;
  updatedAt: string;
}

export interface TenantCustomerRecord {
  id: string;
  tenantId: string;
  email: string;
  fullName: string;
  countryCode: string;
  resellerOrgId: string | null;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface TenantSaleRecord {
  id: string;
  tenantId: string;
  tenantCustomerId: string;
  tenantProductId: string;
  resellerOrgId: string | null;
  currency: 'SAR' | 'AED' | 'EUR' | 'USD' | 'GBP';
  retailPriceMinor: number;
  wholesaleCostMinor: number;
  platformFeeMinor: number;
  resellerCommissionMinor: number;
  partnerNetMarginMinor: number;
  journalId: string;
  fraudFlag: string | null;
  createdAt: string;
}

let catalogReady: Promise<unknown> | null = null;

async function ensureCatalogTables() {
  await ensureEnterpriseTables();
  const db = await getDb();
  catalogReady ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_tenant_products (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          base_plan_id TEXT NOT NULL,
          product_type TEXT NOT NULL DEFAULT 'esim',
          brand_product_name TEXT NOT NULL,
          brand_description TEXT NOT NULL DEFAULT '',
          country_coverage_json TEXT NOT NULL DEFAULT '[]',
          data_allowance_mb INTEGER NOT NULL DEFAULT 0,
          validity_days INTEGER NOT NULL DEFAULT 30,
          currency TEXT NOT NULL DEFAULT 'SAR',
          wholesale_cost_minor INTEGER NOT NULL,
          retail_price_minor INTEGER NOT NULL,
          partner_margin_minor INTEGER NOT NULL,
          reseller_margin_pct REAL NOT NULL DEFAULT 10,
          assigned_provider_id TEXT NOT NULL DEFAULT 'firsty',
          available INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_tenant_customers (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          email_lower TEXT NOT NULL,
          full_name TEXT NOT NULL,
          country_code TEXT NOT NULL DEFAULT 'SA',
          reseller_org_id TEXT,
          status TEXT NOT NULL DEFAULT 'active',
          created_at TEXT NOT NULL,
          UNIQUE (tenant_id, email_lower)
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_tenant_sales (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          tenant_customer_id TEXT NOT NULL,
          tenant_product_id TEXT NOT NULL,
          reseller_org_id TEXT,
          currency TEXT NOT NULL DEFAULT 'SAR',
          retail_price_minor INTEGER NOT NULL,
          wholesale_cost_minor INTEGER NOT NULL,
          platform_fee_minor INTEGER NOT NULL,
          reseller_commission_minor INTEGER NOT NULL,
          partner_net_margin_minor INTEGER NOT NULL,
          journal_id TEXT NOT NULL,
          fraud_flag TEXT,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_tp_tenant ON telebey_tenant_products (tenant_id)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_tc_tenant ON telebey_tenant_customers (tenant_id)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_ts_tenant ON telebey_tenant_sales (tenant_id, created_at DESC)'
      ],
      'write'
    )
    .catch((err) => {
      catalogReady = null;
      throw err;
    });
  await catalogReady;
  return db;
}

export async function createTenantProduct(input: {
  tenantId: string;
  basePlanId: string;
  productType?: TenantProductRecord['productType'];
  brandProductName: string;
  brandDescription?: string;
  retailPriceMinor: number;
  resellerMarginPct?: number;
  actor: string;
}): Promise<TenantProductRecord> {
  const db = await ensureCatalogTables();
  const tenant = await getEnterpriseTenant(input.tenantId);
  if (!tenant) throw new Error(`Tenant "${input.tenantId}" not found.`);

  const plan = await getPlan(input.basePlanId);
  if (!plan || !plan.isActive) throw new Error(`Base Telebey plan "${input.basePlanId}" is unavailable.`);

  // Compute deterministic wholesale cost (65% of base retail scaled by currency FX) without exposing carrier secrets
  const fx = tenant.currency === 'SAR' ? 3.75 : tenant.currency === 'AED' ? 3.67 : tenant.currency === 'EUR' ? 0.92 : 1;
  const wholesaleCostMinor = Math.max(100, Math.round(plan.priceCents * fx * 0.65));
  const retailPriceMinor = Math.floor(input.retailPriceMinor);
  if (retailPriceMinor < wholesaleCostMinor) {
    throw new Error(`BELOW_WHOLESALE_PRICE: retailPriceMinor (${retailPriceMinor}) cannot be lower than wholesale cost (${wholesaleCostMinor}).`);
  }

  const partnerMarginMinor = retailPriceMinor - wholesaleCostMinor;
  const resellerMarginPct = Math.max(0, Math.min(40, Number(input.resellerMarginPct ?? 10)));
  const id = `tprod_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const assignedProviderId = tenant.assignedProviders[0] || 'firsty';

  await db.execute({
    sql: `INSERT INTO telebey_tenant_products
      (id, tenant_id, base_plan_id, product_type, brand_product_name, brand_description, country_coverage_json, data_allowance_mb, validity_days, currency, wholesale_cost_minor, retail_price_minor, partner_margin_minor, reseller_margin_pct, assigned_provider_id, available, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    args: [
      id,
      input.tenantId,
      plan.id,
      input.productType ?? 'esim',
      input.brandProductName.trim().slice(0, 140),
      (input.brandDescription ?? plan.description).trim().slice(0, 600),
      JSON.stringify(plan.countries),
      plan.dataLimitMb,
      plan.validityDays,
      tenant.currency,
      wholesaleCostMinor,
      retailPriceMinor,
      partnerMarginMinor,
      resellerMarginPct,
      assignedProviderId,
      now
    ]
  });

  await recordTenantAudit(input.tenantId, input.actor, 'product.created', `tprod:${id}`, `${input.brandProductName} (${retailPriceMinor} ${tenant.currency})`);

  return {
    id,
    tenantId: input.tenantId,
    basePlanId: plan.id,
    productType: input.productType ?? 'esim',
    brandProductName: input.brandProductName.trim().slice(0, 140),
    brandDescription: (input.brandDescription ?? plan.description).trim().slice(0, 600),
    countryCoverage: plan.countries,
    dataAllowanceMb: plan.dataLimitMb,
    validityDays: plan.validityDays,
    currency: tenant.currency,
    wholesaleCostMinor,
    retailPriceMinor,
    partnerMarginMinor,
    resellerMarginPct,
    assignedProviderId,
    available: true,
    updatedAt: now
  };
}

export async function listTenantProducts(tenantId: string): Promise<TenantProductRecord[]> {
  const db = await ensureCatalogTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_tenant_products WHERE tenant_id = ? ORDER BY updated_at DESC', args: [tenantId] });
  return res.rows.map((r) => ({
    id: String(r.id),
    tenantId: String(r.tenant_id),
    basePlanId: String(r.base_plan_id),
    productType: String(r.product_type) as TenantProductRecord['productType'],
    brandProductName: String(r.brand_product_name),
    brandDescription: String(r.brand_description),
    countryCoverage: JSON.parse(String(r.country_coverage_json ?? '[]')) as string[],
    dataAllowanceMb: Number(r.data_allowance_mb),
    validityDays: Number(r.validity_days),
    currency: String(r.currency) as TenantProductRecord['currency'],
    wholesaleCostMinor: Number(r.wholesale_cost_minor),
    retailPriceMinor: Number(r.retail_price_minor),
    partnerMarginMinor: Number(r.partner_margin_minor),
    resellerMarginPct: Number(r.reseller_margin_pct),
    assignedProviderId: String(r.assigned_provider_id),
    available: Boolean(r.available),
    updatedAt: String(r.updated_at)
  }));
}

/** Onboard a child Reseller under an Enterprise Partner, respecting maxResellerDepth. */
export async function registerTenantReseller(input: {
  tenantId: string;
  companyName: string;
  contactEmail: string;
  countryCode?: string;
  commissionPct?: number;
  actor: string;
}) {
  const tenant = await getEnterpriseTenant(input.tenantId);
  if (!tenant) throw new Error(`Tenant "${input.tenantId}" not found.`);
  const commissionPct = Math.max(1, Math.min(35, Number(input.commissionPct ?? 10)));

  const reseller = await registerB2bOrg({
    name: input.companyName.trim(),
    countryCode: (input.countryCode || 'SA').toUpperCase(),
    level: 'reseller',
    parentOrgId: tenant.orgId,
    contactEmail: input.contactEmail.trim(),
    commissionRatePct: commissionPct
  });
  await recordTenantAudit(input.tenantId, input.actor, 'reseller.registered', `org:${reseller.id}`, `${reseller.name} (${commissionPct}%)`);
  return reseller;
}

export async function registerTenantCustomer(input: {
  tenantId: string;
  email: string;
  fullName: string;
  countryCode?: string;
  resellerOrgId?: string | null;
  actor: string;
}): Promise<TenantCustomerRecord> {
  const db = await ensureCatalogTables();
  const tenant = await getEnterpriseTenant(input.tenantId);
  if (!tenant) throw new Error(`Tenant "${input.tenantId}" not found.`);

  const id = `tcust_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const emailLower = input.email.trim().toLowerCase();

  await db.execute({
    sql: `INSERT INTO telebey_tenant_customers (id, tenant_id, email_lower, full_name, country_code, reseller_org_id, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
    args: [id, input.tenantId, emailLower, input.fullName.trim().slice(0, 120), (input.countryCode || 'SA').toUpperCase(), input.resellerOrgId ?? null, now]
  });

  await recordTenantAudit(input.tenantId, input.actor, 'customer.created', `tcust:${id}`, emailLower);
  return {
    id,
    tenantId: input.tenantId,
    email: emailLower,
    fullName: input.fullName.trim().slice(0, 120),
    countryCode: (input.countryCode || 'SA').toUpperCase(),
    resellerOrgId: input.resellerOrgId ?? null,
    status: 'active',
    createdAt: now
  };
}

export async function listTenantCustomers(tenantId: string): Promise<TenantCustomerRecord[]> {
  const db = await ensureCatalogTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_tenant_customers WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100', args: [tenantId] });
  return res.rows.map((r) => ({
    id: String(r.id),
    tenantId: String(r.tenant_id),
    email: String(r.email_lower),
    fullName: String(r.full_name),
    countryCode: String(r.country_code),
    resellerOrgId: r.reseller_org_id ? String(r.reseller_org_id) : null,
    status: String(r.status) as 'active' | 'suspended',
    createdAt: String(r.created_at)
  }));
}

/**
 * Records a white-label sale with traceable double-entry accounting:
 * - Debit: Partner Settlement Receivable (retailPriceMinor)
 * - Credit: Telebey Wholesale Revenue (wholesaleCostMinor)
 * - Credit: Telebey Platform Fee Revenue (platformFeeMinor)
 * - Credit: Reseller Commission Payable (resellerCommissionMinor, when attributed)
 * - Credit: Enterprise Partner Net Margin Payable (partnerNetMarginMinor)
 */
export async function recordTenantSale(input: {
  tenantId: string;
  tenantCustomerId: string;
  tenantProductId: string;
  resellerOrgId?: string | null;
  actor: string;
}): Promise<TenantSaleRecord> {
  const db = await ensureCatalogTables();
  const tenant = await getEnterpriseTenant(input.tenantId);
  if (!tenant) throw new Error(`Tenant "${input.tenantId}" not found.`);

  const [prodRes, custRes] = await Promise.all([
    db.execute({ sql: 'SELECT * FROM telebey_tenant_products WHERE id = ?', args: [input.tenantProductId] }),
    db.execute({ sql: 'SELECT * FROM telebey_tenant_customers WHERE id = ?', args: [input.tenantCustomerId] })
  ]);
  const prod = prodRes.rows[0];
  const cust = custRes.rows[0];
  if (!prod || String(prod.tenant_id) !== input.tenantId) {
    throw new Error('CROSS_TENANT_ACCESS_BLOCKED: Product does not belong to this tenant.');
  }
  if (!cust || String(cust.tenant_id) !== input.tenantId) {
    throw new Error('CROSS_TENANT_ACCESS_BLOCKED: Customer does not belong to this tenant.');
  }

  const retail = Number(prod.retail_price_minor);
  const wholesale = Number(prod.wholesale_cost_minor);
  const platformFee = Math.round((retail * tenant.transactionFeeBps) / 10000);
  const resellerOrgId = input.resellerOrgId ?? (cust.reseller_org_id ? String(cust.reseller_org_id) : null);
  const grossMargin = Math.max(0, retail - wholesale - platformFee);
  const resellerCommission = resellerOrgId ? Math.round((grossMargin * Number(prod.reseller_margin_pct)) / 100) : 0;
  const partnerNetMargin = retail - wholesale - platformFee - resellerCommission;
  const currency = String(prod.currency) as TenantSaleRecord['currency'];
  const saleId = `tsale_${randomUUID().slice(0, 10)}`;

  // Post balanced double-entry journal entry (SUM(debits) === SUM(credits))
  const lines: Array<{ accountCode: string; accountType: 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EXPENSE'; debitMinor: number; creditMinor: number }> = [
    { accountCode: `ASSET:TENANT_RECEIVABLE:${input.tenantId}`, accountType: 'ASSET', debitMinor: retail, creditMinor: 0 },
    { accountCode: `REVENUE:TELEBEY_WHOLESALE:${input.tenantId}`, accountType: 'REVENUE', debitMinor: 0, creditMinor: wholesale }
  ];
  if (platformFee > 0) {
    lines.push({ accountCode: `REVENUE:TELEBEY_PLATFORM_FEE:${input.tenantId}`, accountType: 'REVENUE', debitMinor: 0, creditMinor: platformFee });
  }
  if (resellerCommission > 0 && resellerOrgId) {
    lines.push({
      accountCode: `LIABILITY:RESELLER_COMMISSION:${resellerOrgId}`,
      accountType: 'LIABILITY',
      debitMinor: 0,
      creditMinor: resellerCommission
    });
  }
  if (partnerNetMargin > 0) {
    lines.push({
      accountCode: `LIABILITY:PARTNER_NET_MARGIN:${input.tenantId}`,
      accountType: 'LIABILITY',
      debitMinor: 0,
      creditMinor: partnerNetMargin
    });
  } else if (partnerNetMargin < 0) {
    lines.push({
      accountCode: `ASSET:PARTNER_DEFICIT:${input.tenantId}`,
      accountType: 'ASSET',
      debitMinor: Math.abs(partnerNetMargin),
      creditMinor: 0
    });
  }

  const journal = await postDoubleEntryJournal({
    referenceId: saleId,
    referenceType: 'enterprise_whitelabel_sale',
    currency,
    description: `White-label sale ${saleId} for tenant ${input.tenantId}`,
    actor: input.actor,
    lines
  });

  const fraudFlag = partnerNetMargin < 0 ? 'negative_partner_margin_review' : null;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_tenant_sales
      (id, tenant_id, tenant_customer_id, tenant_product_id, reseller_org_id, currency, retail_price_minor, wholesale_cost_minor, platform_fee_minor, reseller_commission_minor, partner_net_margin_minor, journal_id, fraud_flag, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      saleId,
      input.tenantId,
      input.tenantCustomerId,
      input.tenantProductId,
      resellerOrgId,
      currency,
      retail,
      wholesale,
      platformFee,
      resellerCommission,
      partnerNetMargin,
      journal.id,
      fraudFlag,
      now
    ]
  });

  await recordTenantAudit(input.tenantId, input.actor, 'sale.recorded', `tsale:${saleId}`, `retail=${retail},journal=${journal.id}`);
  return {
    id: saleId,
    tenantId: input.tenantId,
    tenantCustomerId: input.tenantCustomerId,
    tenantProductId: input.tenantProductId,
    resellerOrgId,
    currency,
    retailPriceMinor: retail,
    wholesaleCostMinor: wholesale,
    platformFeeMinor: platformFee,
    resellerCommissionMinor: resellerCommission,
    partnerNetMarginMinor: partnerNetMargin,
    journalId: journal.id,
    fraudFlag,
    createdAt: now
  };
}

export async function listTenantSales(tenantId: string): Promise<TenantSaleRecord[]> {
  const db = await ensureCatalogTables();
  const res = await db.execute({ sql: 'SELECT * FROM telebey_tenant_sales WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100', args: [tenantId] });
  return res.rows.map((r) => ({
    id: String(r.id),
    tenantId: String(r.tenant_id),
    tenantCustomerId: String(r.tenant_customer_id),
    tenantProductId: String(r.tenant_product_id),
    resellerOrgId: r.reseller_org_id ? String(r.reseller_org_id) : null,
    currency: String(r.currency) as TenantSaleRecord['currency'],
    retailPriceMinor: Number(r.retail_price_minor),
    wholesaleCostMinor: Number(r.wholesale_cost_minor),
    platformFeeMinor: Number(r.platform_fee_minor),
    resellerCommissionMinor: Number(r.reseller_commission_minor),
    partnerNetMarginMinor: Number(r.partner_net_margin_minor),
    journalId: String(r.journal_id),
    fraudFlag: r.fraud_flag ? String(r.fraud_flag) : null,
    createdAt: String(r.created_at)
  }));
}

/** Unified Enterprise Partner Dashboard payload strictly isolated to one tenant. */
export async function getEnterpriseDashboardSnapshot(tenantId: string) {
  const tenant = await getEnterpriseTenant(tenantId);
  if (!tenant) throw new Error(`Tenant "${tenantId}" not found.`);

  const [brand, domains, products, customers, sales, resellers, apiKeys, auditLogs] = await Promise.all([
    getEnterpriseBrand(tenantId),
    listBrandDomains(tenantId),
    listTenantProducts(tenantId),
    listTenantCustomers(tenantId),
    listTenantSales(tenantId),
    listB2bOrgs(tenant.orgId),
    listTenantApiKeys(tenantId),
    listTenantAuditLogs(tenantId, 25)
  ]);

  const grossRevenueMinor = sales.reduce((sum, s) => sum + s.retailPriceMinor, 0);
  const wholesaleCostMinor = sales.reduce((sum, s) => sum + s.wholesaleCostMinor, 0);
  const platformFeesMinor = sales.reduce((sum, s) => sum + s.platformFeeMinor, 0);
  const resellerCommissionsMinor = sales.reduce((sum, s) => sum + s.resellerCommissionMinor, 0);
  const partnerNetMarginMinor = sales.reduce((sum, s) => sum + s.partnerNetMarginMinor, 0);

  return {
    tenant,
    dashboardSections: [
      'overview',
      'revenue',
      'sales',
      'customers',
      'subscriptions',
      'products',
      'pricing',
      'resellers',
      'payments',
      'api_credentials',
      'webhooks',
      'invoices',
      'reports',
      'support',
      'brand_configuration',
      'team_and_roles'
    ],
    overview: {
      currency: tenant.currency,
      totalSalesCount: sales.length,
      grossRevenueMinor,
      wholesaleCostMinor,
      platformFeesMinor,
      resellerCommissionsMinor,
      partnerNetMarginMinor,
      activeCustomers: customers.filter((c) => c.status === 'active').length,
      activeProducts: products.filter((p) => p.available).length,
      activeResellers: resellers.length,
      verifiedDomains: domains.filter((d) => d.status === 'verified_ssl_active').length,
      fraudAlertsCount: sales.filter((s) => Boolean(s.fraudFlag)).length
    },
    brand,
    domains,
    products,
    customers,
    resellers: resellers.map((r) => ({
      id: r.id,
      companyName: r.name,
      level: r.level,
      countryCode: r.countryCode,
      verificationStatus: r.verificationStatus,
      commissionPct: r.commissionRatePct
    })),
    sales: sales.slice(0, 25),
    apiCredentials: apiKeys,
    auditLogs
  };
}
