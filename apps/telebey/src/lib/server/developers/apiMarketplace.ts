import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';
import type { DevScope } from './devApps';

/**
 * Telebey API Catalogue & Commercial Marketplace (Next Level 09 — Sections 2 & 6).
 * Transparent pricing models; never charges developers without explicit agreement.
 */

export type MarketplaceCategory = 'CUSTOMER' | 'PRODUCT' | 'TELECOM' | 'FINANCIAL' | 'PARTNER';
export type CommercialPlanModel = 'free_developer' | 'pay_as_you_go' | 'monthly_pro' | 'usage_based' | 'enterprise_agreement';

export interface MarketplaceApiProduct {
  id: string;
  category: MarketplaceCategory;
  name: string;
  description: string;
  version: 'v1';
  endpoints: string[];
  requiredScopes: DevScope[];
  rateLimitPerMin: number;
  sandboxAvailable: boolean;
  commercialModels: CommercialPlanModel[];
  docsPath: string;
}

export const API_MARKETPLACE_CATALOG: MarketplaceApiProduct[] = [
  {
    id: 'api_customer_core',
    category: 'CUSTOMER',
    name: 'Customer Account & Profile API',
    description: 'Manage authenticated customer profiles, account summaries, and device push registrations.',
    version: 'v1',
    endpoints: ['/api/v1/users', '/api/v1/accounts', '/api/v1/devices'],
    requiredScopes: ['customers:read'],
    rateLimitPerMin: 300,
    sandboxAvailable: true,
    commercialModels: ['free_developer', 'monthly_pro', 'enterprise_agreement'],
    docsPath: '/docs/developers/api-catalogue.md'
  },
  {
    id: 'api_product_catalog',
    category: 'PRODUCT',
    name: 'Global Product, Coverage & Pricing API',
    description: 'Query 10 global telecom categories, country markets (SA/AE/NL/BE/EU), live VAT pricing & TMF620 ProductOffering.',
    version: 'v1',
    endpoints: ['/api/v1/packages', '/api/v1/markets', '/api/v1/pricing', '/api/v1/tmf/productCatalogManagement/v4/productOffering'],
    requiredScopes: ['products:read', 'pricing:read'],
    rateLimitPerMin: 600,
    sandboxAvailable: true,
    commercialModels: ['free_developer', 'pay_as_you_go', 'monthly_pro'],
    docsPath: '/docs/developers/api-catalogue.md'
  },
  {
    id: 'api_telecom_esim',
    category: 'TELECOM',
    name: 'SIM, eSIM Provisioning, Subscriptions & Usage API',
    description: 'Provision GSMA-certified eSIM profiles, activate SIMs, track deduplicated usage, roaming & TMF635/638/641/677.',
    version: 'v1',
    endpoints: ['/api/v1/esim', '/api/v1/sim', '/api/v1/subscriptions', '/api/v1/usage', '/api/v1/tmf/serviceOrdering/v4/serviceOrder'],
    requiredScopes: ['telecom:read', 'telecom:provision', 'subscriptions:read', 'usage:read'],
    rateLimitPerMin: 240,
    sandboxAvailable: true,
    commercialModels: ['pay_as_you_go', 'usage_based', 'enterprise_agreement'],
    docsPath: '/docs/developers/api-catalogue.md'
  },
  {
    id: 'api_financial_billing',
    category: 'FINANCIAL',
    name: 'Payments, Invoices & Statements API',
    description: 'Inspect PCI SAQ-A payment gateway status, multi-currency FX quotes, billing history & sequential invoices.',
    version: 'v1',
    endpoints: ['/api/v1/finance/payments', '/api/v1/finance/invoices', '/api/v1/billing'],
    requiredScopes: ['financial:read'],
    rateLimitPerMin: 180,
    sandboxAvailable: true,
    commercialModels: ['monthly_pro', 'usage_based', 'enterprise_agreement'],
    docsPath: '/docs/developers/api-catalogue.md'
  },
  {
    id: 'api_partner_reseller',
    category: 'PARTNER',
    name: 'Partner, Reseller & White-Label Distribution API',
    description: 'B2B wholesale catalog, idempotent eSIM ordering, TMF622 ProductOrder, white-label domain config & reseller telemetry.',
    version: 'v1',
    endpoints: ['/api/v1/partner/catalog', '/api/v1/partner/orders', '/api/v1/partner/subscriptions', '/api/v1/tmf/productOrderingManagement/v4/productOrder'],
    requiredScopes: ['partner:read', 'partner:write'],
    rateLimitPerMin: 300,
    sandboxAvailable: true,
    commercialModels: ['usage_based', 'enterprise_agreement'],
    docsPath: '/docs/developers/marketplace.md'
  }
];

let ready: Promise<unknown> | null = null;

async function ensureMarketplaceTable() {
  const db = await getDb();
  ready ??= db
    .execute(`CREATE TABLE IF NOT EXISTS telebey_marketplace_access (
      id TEXT PRIMARY KEY,
      app_id TEXT NOT NULL,
      api_product_id TEXT NOT NULL,
      commercial_model TEXT NOT NULL,
      explicit_agreement_accepted INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      UNIQUE (app_id, api_product_id)
    )`)
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

export async function subscribeAppToMarketplaceApi(input: {
  appId: string;
  apiProductId: string;
  commercialModel: CommercialPlanModel;
  explicitAgreementAccepted: boolean;
}) {
  const product = API_MARKETPLACE_CATALOG.find((p) => p.id === input.apiProductId);
  if (!product) throw new Error(`API product "${input.apiProductId}" not found in marketplace.`);
  if (!product.commercialModels.includes(input.commercialModel)) {
    throw new Error(`Commercial model "${input.commercialModel}" is not offered for "${product.name}".`);
  }
  if (input.commercialModel !== 'free_developer' && !input.explicitAgreementAccepted) {
    throw new Error('COMMERCIAL_AGREEMENT_REQUIRED: Paid API plans require explicit pricing agreement confirmation.');
  }

  const db = await ensureMarketplaceTable();
  const id = `mkt_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const status = input.commercialModel === 'enterprise_agreement' ? 'pending_sales_approval' : 'active';

  await db.execute({
    sql: `INSERT INTO telebey_marketplace_access (id, app_id, api_product_id, commercial_model, explicit_agreement_accepted, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(app_id, api_product_id) DO UPDATE SET commercial_model = excluded.commercial_model, explicit_agreement_accepted = excluded.explicit_agreement_accepted, status = excluded.status`,
    args: [id, input.appId, input.apiProductId, input.commercialModel, input.explicitAgreementAccepted ? 1 : 0, status, now]
  });

  return { id, appId: input.appId, apiProductId: product.id, apiName: product.name, commercialModel: input.commercialModel, status, createdAt: now };
}
