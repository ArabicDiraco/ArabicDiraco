import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

let site, amal, admin;

before(async () => {
  site = await openSite({ env: { SUPPLIER: 'mock' } });
  amal = site.member('amal');
  admin = site.admin();
});

after(() => site?.close());

test('OpenAPI 3.1 documents all Next Level 05 B2B, White-Label, TM Forum, and Developer Portal endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  for (const p of [
    '/b2b/orgs',
    '/b2b/resellers',
    '/whitelabel',
    '/tmf/productCatalogManagement/v4/productOffering',
    '/tmf/productOrderingManagement/v4/productOrder',
    '/tmf/productInventory/v4/product',
    '/developer/portal',
    '/b2b/ai-ops'
  ]) {
    assert.ok(res.json.paths[p], `OpenAPI missing ${p}`);
  }
});

test('Multi-tenant B2B orgs enforce 4-tier hierarchy validation, team roles, verification, and strict cross-tenant isolation', async () => {
  // Onboard two separate partners (Tenant A = Master Distributor, Tenant B = Unrelated Reseller)
  const pA = await site.ask('POST', '/api/v1/admin/partners', {
    as: admin,
    body: { name: 'Saudi Master Telecom', contactEmail: 'master@sauditel.example', tier: 'reseller_gold', sandbox: true }
  });
  assert.equal(pA.status, 201, pA.text);

  const pB = await site.ask('POST', '/api/v1/admin/partners', {
    as: admin,
    body: { name: 'Independent Rival Reseller', contactEmail: 'rival@other.example', tier: 'reseller_bronze', sandbox: true }
  });
  assert.equal(pB.status, 201, pB.text);

  // Register Level 1 Master Distributor -> Level 2 Regional -> Level 3 Reseller
  const master = await site.ask('POST', '/api/v1/b2b/orgs', {
    as: admin,
    body: {
      action: 'register',
      name: 'Saudi Master Telecom',
      contactEmail: 'master@sauditel.example',
      registrationNumber: 'CR-1010998877',
      vatId: '300011223300003',
      countryCode: 'SA',
      level: 'master_distributor',
      partnerId: pA.json.data.partner.id,
      commissionRatePct: 4,
      creditLimitMinor: 50000
    }
  });
  assert.equal(master.status, 201, master.text);
  assert.equal(master.json.data.org.verificationStatus, 'pending');

  // Verify organization (human admin approval)
  const verified = await site.ask('POST', '/api/v1/b2b/orgs', {
    as: admin,
    body: { action: 'verify', orgId: master.json.data.org.id, verificationStatus: 'verified' }
  });
  assert.equal(verified.status, 200, verified.text);
  assert.equal(verified.json.data.org.verificationStatus, 'verified');

  // Add team developer to Master Distributor
  const mem = await site.ask('POST', '/api/v1/b2b/orgs', {
    as: admin,
    body: { action: 'add_member', orgId: master.json.data.org.id, memberEmail: 'dev@sauditel.example', memberRole: 'developer' }
  });
  assert.equal(mem.status, 201, mem.text);

  const regional = await site.ask('POST', '/api/v1/b2b/orgs', {
    as: admin,
    body: {
      action: 'register',
      name: 'Riyadh Regional Dist',
      contactEmail: 'riyadh@sauditel.example',
      level: 'regional_distributor',
      parentOrgId: master.json.data.org.id,
      commissionRatePct: 6
    }
  });
  assert.equal(regional.status, 201, regional.text);

  const reseller = await site.ask('POST', '/api/v1/b2b/orgs', {
    as: admin,
    body: {
      action: 'register',
      name: 'Jeddah Travel eSIM',
      contactEmail: 'jeddah@travel.example',
      level: 'reseller',
      parentOrgId: regional.json.data.org.id,
      commissionRatePct: 10
    }
  });
  assert.equal(reseller.status, 201, reseller.text);

  // Invalid hierarchy inversion (reseller trying to parent a master_distributor) MUST fail with 400
  const invalidHierarchy = await site.ask('POST', '/api/v1/b2b/orgs', {
    as: admin,
    body: {
      action: 'register',
      name: 'Invalid Master Under Reseller',
      contactEmail: 'bad@example.com',
      level: 'master_distributor',
      parentOrgId: reseller.json.data.org.id
    }
  });
  assert.equal(invalidHierarchy.status, 400);

  // Unrelated Tenant B org
  const rivalOrg = await site.ask('POST', '/api/v1/b2b/orgs', {
    as: admin,
    body: {
      action: 'register',
      name: 'Independent Rival Reseller',
      contactEmail: 'rival@other.example',
      level: 'reseller',
      partnerId: pB.json.data.partner.id
    }
  });
  assert.equal(rivalOrg.status, 201, rivalOrg.text);

  // MULTI-TENANT ISOLATION: Tenant B cannot inspect Tenant A's organization
  const crossTenant = await site.ask('GET', `/api/v1/b2b/orgs?orgId=${master.json.data.org.id}`, {
    headers: { authorization: `Bearer ${pB.json.data.apiKey}` }
  });
  assert.equal(crossTenant.status, 403, crossTenant.text);
  assert.equal(crossTenant.json.error.code, 'TENANT_ISOLATION_VIOLATION');

  // Tenant A CAN read its own org and direct sub-resellers
  const ownView = await site.ask('GET', '/api/v1/b2b/orgs', {
    headers: { authorization: `Bearer ${pA.json.data.apiKey}` }
  });
  assert.equal(ownView.status, 200, ownView.text);
  assert.equal(ownView.json.data.org.id, master.json.data.org.id);
  assert.equal(ownView.json.data.subResellers.length, 1);

  // 4-Level commission calculation across Reseller (10%) -> Regional (6%) -> Master (4%) = 20% total
  const comm = await site.ask('POST', '/api/v1/b2b/resellers', {
    as: admin,
    body: { action: 'commission_preview', orgId: reseller.json.data.org.id, orderTotalMinor: 10000 }
  });
  assert.equal(comm.status, 200, comm.text);
  assert.equal(comm.json.data.hierarchyChain.length, 3);
  assert.equal(comm.json.data.totalCommissionMinor, 2000);
  assert.equal(comm.json.data.netToTelebeyMinor, 8000);

  // Auditable ledger topup + debit + credit-limit protection
  const topup = await site.ask('POST', '/api/v1/b2b/resellers', {
    as: admin,
    body: { action: 'ledger', orgId: master.json.data.org.id, kind: 'credit_topup', amountMinor: 100000, referenceId: 'WIRE-001' }
  });
  assert.equal(topup.status, 201, topup.text);
  assert.equal(topup.json.data.entry.balanceAfterMinor, 100000);

  const overdraft = await site.ask('POST', '/api/v1/b2b/resellers', {
    as: admin,
    body: { action: 'ledger', orgId: master.json.data.org.id, kind: 'order_debit', amountMinor: 500000 }
  });
  assert.equal(overdraft.status, 400);

  // AGPL-safe CGRateS external rating adapter falls back cleanly to Telebey native pricing
  const rated = await site.ask('POST', '/api/v1/b2b/resellers', {
    as: admin,
    body: { action: 'rate_event', orgId: master.json.data.org.id, market: 'SA' }
  });
  assert.equal(rated.status, 200, rated.text);
  assert.equal(rated.json.data.engine, 'telebey-native-fallback');
  assert.equal(rated.json.data.currency, 'SAR');
});

test('White-label tenant config validates SSRF URLs and resolves public storefront branding without leaking internal IDs', async () => {
  // SSRF-blocked logo URL rejected
  const badLogo = await site.ask('POST', '/api/v1/whitelabel', {
    as: admin,
    body: {
      orgId: 'org_wl_demo',
      customDomain: 'esim.gulfbrand.example',
      brandName: 'GulfBrand Mobile',
      logoUrl: 'http://127.0.0.1:8080/internal-logo.png'
    }
  });
  assert.equal(badLogo.status, 400, badLogo.text);

  // Valid white-label tenant saved
  const saved = await site.ask('POST', '/api/v1/whitelabel', {
    as: admin,
    body: {
      orgId: 'org_wl_demo',
      customDomain: 'esim.gulfbrand.example',
      brandName: 'GulfBrand Mobile',
      logoUrl: 'https://cdn.gulfbrand.example/logo.svg',
      primaryColor: '#0066cc',
      allowedMarkets: ['SA', 'AE'],
      retailMarkupPct: 20,
      supportEmail: 'help@gulfbrand.example'
    }
  });
  assert.equal(saved.status, 200, saved.text);

  // Public custom domain resolver returns safe branding only (no internal orgId)
  const resolved = await site.ask('GET', '/api/v1/whitelabel?domain=esim.gulfbrand.example');
  assert.equal(resolved.status, 200, resolved.text);
  assert.equal(resolved.json.data.tenant.brandName, 'GulfBrand Mobile');
  assert.equal(resolved.json.data.tenant.orgId, undefined);
});

test('TM Forum Open APIs (TMF620/622/637) and Developer Portal work end-to-end with Partner credentials and request logs', async () => {
  const created = await site.ask('POST', '/api/v1/admin/partners', {
    as: admin,
    body: { name: 'TMF MVNO Carrier', contactEmail: 'api@mvno.example', tier: 'reseller_gold', sandbox: true }
  });
  const partnerHeaders = { authorization: `Bearer ${created.json.data.apiKey}` };

  // TMF620 Product Catalog
  const tmfCat = await site.ask('GET', '/api/v1/tmf/productCatalogManagement/v4/productOffering?market=SA', { headers: partnerHeaders });
  assert.equal(tmfCat.status, 200, tmfCat.text);
  assert.equal(tmfCat.json.data.standard, 'TMF620_ProductCatalog_v4');
  assert.equal(tmfCat.json.data.productOffering[0]['@type'], 'ProductOffering');
  const offeringId = tmfCat.json.data.productOffering[0].id;

  // TMF622 Product Order (idempotent)
  const tmfOrd = await site.ask('POST', '/api/v1/tmf/productOrderingManagement/v4/productOrder', {
    headers: { ...partnerHeaders, 'idempotency-key': 'tmf622_order_001' },
    body: {
      externalId: 'MVNO-PO-901',
      market: 'SA',
      productOrderItem: [{ quantity: 1, productOffering: { id: offeringId } }]
    }
  });
  assert.equal(tmfOrd.status, 201, tmfOrd.text);
  assert.equal(tmfOrd.json.data.productOrder['@type'], 'ProductOrder');
  assert.equal(tmfOrd.json.data.productOrder.state, 'completed');

  // TMF637 Product Inventory
  const tmfInv = await site.ask('GET', '/api/v1/tmf/productInventory/v4/product', { headers: partnerHeaders });
  assert.equal(tmfInv.status, 200, tmfInv.text);
  assert.equal(tmfInv.json.data.standard, 'TMF637_ProductInventory_v4');
  assert.equal(tmfInv.json.data.count, 1);
  assert.equal(tmfInv.json.data.product[0]['@type'], 'Product');

  // Developer Portal exposes OpenAPI, TMF standards, SDK examples & partner's own request logs
  const portal = await site.ask('GET', '/api/v1/developer/portal', { headers: partnerHeaders });
  assert.equal(portal.status, 200, portal.text);
  assert.equal(portal.json.data.standards.tmForumOpenApis.length, 3);
  assert.ok(portal.json.data.sdkExamples.curl && portal.json.data.sdkExamples.typescript && portal.json.data.sdkExamples.python);
  assert.ok(portal.json.data.partnerTelemetry.requestLogs.length >= 1);
});

test('AI B2B Business Operations Assistant enforces RBAC and never executes autonomous approvals or balance edits', async () => {
  const denied = await site.ask('POST', '/api/v1/b2b/ai-ops', {
    as: amal,
    body: { task: 'wholesale_margin_analysis', marketCode: 'SA' }
  });
  assert.equal(denied.status, 403);

  for (const task of ['partner_onboarding_guide', 'product_recommendations', 'wholesale_margin_analysis', 'sales_and_reseller_report']) {
    const res = await site.ask('POST', '/api/v1/b2b/ai-ops', {
      as: admin,
      body: { task, marketCode: 'SA' }
    });
    assert.equal(res.status, 200, `${task}: ${res.text}`);
    assert.equal(res.json.data.mutationsExecuted, false);
    assert.equal(res.json.data.autoApprovalBlocked, true);
    assert.equal(res.json.data.balanceModificationBlocked, true);
    assert.ok(res.json.data.insights.length >= 1);
  }
});
