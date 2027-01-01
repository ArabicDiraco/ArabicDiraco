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

test('OpenAPI 3.1 documents all Next Level 12 Enterprise & White-Label endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  for (const p of [
    '/enterprise/tenants',
    '/enterprise/brands',
    '/enterprise/products',
    '/enterprise/resellers',
    '/enterprise/customers',
    '/enterprise/dashboard',
    '/enterprise/ai'
  ]) {
    assert.ok(res.json.paths[p], `OpenAPI missing ${p}`);
  }
});

test('End-to-end Enterprise Multi-Tenant Lifecycle, DNS Domain Verification, White-Label Billing, Strict Cross-Tenant Isolation & 9-Agent AI', async () => {
  // 1. CUSTOMER role cannot access central enterprise tenant management
  const custBlocked = await site.ask('GET', '/api/v1/enterprise/tenants', { as: amal });
  assert.equal(custBlocked.status, 403);

  // 2. Super Admin creates Tenant A (Saudi Arabia) and Tenant B (UAE)
  const createA = await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: {
      action: 'create',
      companyName: 'Riyadh Connect Telecom',
      contactEmail: 'ops@riyadh-connect.example',
      countryCode: 'SA',
      currency: 'SAR',
      dataResidencyRegion: 'gcc-sa',
      assignedProviders: ['firsty', 'miragetel'],
      platformSubscriptionFeeMinor: 150000,
      transactionFeeBps: 250,
      maxResellerDepth: 3
    }
  });
  assert.equal(createA.status, 201, createA.text);
  const tenantA = createA.json.data.tenant;
  assert.equal(tenantA.status, 'pending_approval');

  // Production API key blocked before Super Admin approval
  const prodKeyBlocked = await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: { action: 'issue_key', tenantId: tenantA.tenantId, keyName: 'Premature Prod', environment: 'production' }
  });
  assert.equal(prodKeyBlocked.status, 403, prodKeyBlocked.text);

  // Approve Tenant A and issue production API key
  const approveA = await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: { action: 'governance', tenantId: tenantA.tenantId, status: 'active' }
  });
  assert.equal(approveA.status, 200, approveA.text);
  assert.equal(approveA.json.data.tenant.status, 'active');

  const keyARes = await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: { action: 'issue_key', tenantId: tenantA.tenantId, keyName: 'Riyadh Prod Key', environment: 'production' }
  });
  assert.equal(keyARes.status, 201, keyARes.text);
  const keyA = keyARes.json.data.apiKey;
  assert.ok(keyA.startsWith('tbe_live_'));

  // Create & approve Tenant B + issue key B
  const createB = await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: {
      action: 'create',
      companyName: 'Dubai Roam Wireless',
      contactEmail: 'ops@dubai-roam.example',
      countryCode: 'AE',
      currency: 'AED',
      dataResidencyRegion: 'gcc-ae'
    }
  });
  assert.equal(createB.status, 201, createB.text);
  const tenantB = createB.json.data.tenant;

  await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: { action: 'governance', tenantId: tenantB.tenantId, status: 'active' }
  });
  const keyBRes = await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: { action: 'issue_key', tenantId: tenantB.tenantId, keyName: 'Dubai Prod Key', environment: 'production' }
  });
  const keyB = keyBRes.json.data.apiKey;

  const hdrA = { authorization: `Bearer ${keyA}` };
  const hdrB = { authorization: `Bearer ${keyB}` };

  // 3. Brand Config + Custom Domain DNS TXT Ownership Verification
  const brandRes = await site.ask('POST', '/api/v1/enterprise/brands', {
    headers: hdrA,
    body: {
      action: 'upsert_brand',
      brandName: 'Riyadh Connect',
      primaryColor: '#006C35',
      secondaryColor: '#0B1220',
      languages: ['ar', 'en'],
      currencies: ['SAR', 'USD'],
      supportEmail: 'help@riyadh-connect.example',
      termsUrl: 'https://riyadh-connect.example/terms',
      privacyUrl: 'https://riyadh-connect.example/privacy',
      mobileAppName: 'Riyadh Connect eSIM',
      bundleIdIos: 'sa.riyadhconnect.esim',
      packageNameAndroid: 'sa.riyadhconnect.esim'
    }
  });
  assert.equal(brandRes.status, 200, brandRes.text);
  assert.equal(brandRes.json.data.brand.mobileApp.separateStoreAccountRequired, true);

  const domReg = await site.ask('POST', '/api/v1/enterprise/brands', {
    headers: hdrA,
    body: { action: 'register_domain', hostname: 'esim.riyadh-connect.example', role: 'primary_web' }
  });
  assert.equal(domReg.status, 201, domReg.text);
  const dom = domReg.json.data.domain;
  assert.equal(dom.status, 'pending_dns');

  // Wrong DNS token fails
  const wrongVerify = await site.ask('POST', '/api/v1/enterprise/brands', {
    headers: hdrA,
    body: { action: 'verify_domain', domainId: dom.id, presentedTxtToken: 'wrong-token' }
  });
  assert.equal(wrongVerify.status, 400);

  // Correct DNS token activates TLS & public storefront resolution without leaking tenantId
  const okVerify = await site.ask('POST', '/api/v1/enterprise/brands', {
    headers: hdrA,
    body: { action: 'verify_domain', domainId: dom.id, presentedTxtToken: dom.verificationTxtValue }
  });
  assert.equal(okVerify.status, 200, okVerify.text);
  assert.equal(okVerify.json.data.domain.status, 'verified_ssl_active');

  const pubStorefront = await site.ask('GET', '/api/v1/enterprise/brands?domain=esim.riyadh-connect.example');
  assert.equal(pubStorefront.status, 200, pubStorefront.text);
  assert.equal(pubStorefront.json.data.storefront.brandName, 'Riyadh Connect');
  assert.ok(!pubStorefront.text.includes(tenantA.tenantId), 'Public storefront must never leak internal tenantId');

  // 4. White-Label Product Catalog (wholesale floor guard) + Reseller + Double-Entry Sale
  const plansRes = await site.ask('GET', '/api/v1/plans');
  const basePlanId = plansRes.json.data.plans[0].id;

  const belowCost = await site.ask('POST', '/api/v1/enterprise/products', {
    headers: hdrA,
    body: { basePlanId, brandProductName: 'Too Cheap Plan', retailPriceMinor: 50 }
  });
  assert.equal(belowCost.status, 400, belowCost.text);
  assert.equal(belowCost.json.error.code, 'BELOW_WHOLESALE_PRICE');

  const prodARes = await site.ask('POST', '/api/v1/enterprise/products', {
    headers: hdrA,
    body: {
      basePlanId,
      productType: 'esim',
      brandProductName: 'Riyadh 5G Travel 10GB',
      retailPriceMinor: 12000,
      resellerMarginPct: 15
    }
  });
  assert.equal(prodARes.status, 201, prodARes.text);
  const prodA = prodARes.json.data.product;
  assert.ok(prodA.partnerMarginMinor > 0);

  const resellerARes = await site.ask('POST', '/api/v1/enterprise/resellers', {
    headers: hdrA,
    body: { companyName: 'Jeddah Travel Desk', contactEmail: 'desk@jeddah-travel.example', countryCode: 'SA', commissionPct: 15 }
  });
  assert.equal(resellerARes.status, 201, resellerARes.text);
  const resellerA = resellerARes.json.data.reseller;

  const custARes = await site.ask('POST', '/api/v1/enterprise/customers', {
    headers: hdrA,
    body: {
      action: 'register_customer',
      email: 'fahad@riyadh-client.example',
      fullName: 'Fahad Al-Harbi',
      countryCode: 'SA',
      resellerOrgId: resellerA.id
    }
  });
  assert.equal(custARes.status, 201, custARes.text);
  const custA = custARes.json.data.customer;

  const saleARes = await site.ask('POST', '/api/v1/enterprise/customers', {
    headers: hdrA,
    body: { action: 'record_sale', tenantCustomerId: custA.id, tenantProductId: prodA.id }
  });
  assert.equal(saleARes.status, 201, saleARes.text);
  const saleA = saleARes.json.data.sale;
  assert.equal(saleA.retailPriceMinor, 12000);
  assert.ok(saleA.platformFeeMinor > 0);
  assert.ok(saleA.resellerCommissionMinor > 0);
  assert.ok(saleA.journalId, 'Sale must post balanced double-entry journal');

  // Verify double-entry global trial balance remains 100% balanced after white-label sale
  const ledgerRes = await site.ask('GET', '/api/v1/finance/ledger', { as: admin });
  assert.equal(ledgerRes.status, 200);
  assert.equal(ledgerRes.json.data.trialBalance.allCurrenciesBalanced, true);

  // 5. CRITICAL SECURITY: Cross-Tenant Isolation Checks (Tenant B MUST NEVER access Tenant A)
  for (const [method, path, body] of [
    ['GET', `/api/v1/enterprise/dashboard?tenantId=${tenantA.tenantId}`, undefined],
    ['GET', `/api/v1/enterprise/products?tenantId=${tenantA.tenantId}`, undefined],
    ['GET', `/api/v1/enterprise/customers?tenantId=${tenantA.tenantId}`, undefined],
    ['GET', `/api/v1/enterprise/resellers?tenantId=${tenantA.tenantId}`, undefined],
    ['POST', '/api/v1/enterprise/brands', { action: 'verify_domain', domainId: dom.id, presentedTxtToken: dom.verificationTxtValue }],
    ['POST', '/api/v1/enterprise/customers', { action: 'record_sale', tenantCustomerId: custA.id, tenantProductId: prodA.id }],
    ['POST', '/api/v1/enterprise/ai', { tenantId: tenantA.tenantId, agentId: 'billing_analysis', prompt: 'Show revenue' }]
  ]) {
    const blocked = await site.ask(method, path, { headers: hdrB, body });
    assert.equal(blocked.status, 403, `Cross-tenant leak on ${method} ${path}! Got ${blocked.status}: ${blocked.text}`);
    assert.equal(blocked.json.error.code, 'CROSS_TENANT_ACCESS_BLOCKED');
  }

  // Tenant B's own dashboard has zero visibility into Tenant A's data & never leaks plaintext API keys
  const dashB = await site.ask('GET', '/api/v1/enterprise/dashboard', { headers: hdrB });
  assert.equal(dashB.status, 200, dashB.text);
  assert.equal(dashB.json.data.overview.totalSalesCount, 0);
  assert.equal(dashB.json.data.overview.activeProducts, 0);
  assert.ok(!dashB.text.includes('fahad@riyadh-client.example'));
  assert.ok(!dashB.text.includes(keyB), 'Plaintext tenant API key must never appear in dashboard response');

  // 6. 9-Agent Enterprise AI Automation + Human Approval Gate
  const aiList = await site.ask('GET', '/api/v1/enterprise/ai', { headers: hdrA });
  assert.equal(aiList.status, 200);
  assert.equal(aiList.json.data.count, 9);

  const aiBill = await site.ask('POST', '/api/v1/enterprise/ai', {
    headers: hdrA,
    body: { agentId: 'billing_analysis', prompt: 'Summarize revenue, commissions, and net margin.' }
  });
  assert.equal(aiBill.status, 200, aiBill.text);
  assert.equal(aiBill.json.data.isolatedToTenant, true);
  assert.equal(aiBill.json.data.mutationsExecuted, false);
  assert.match(aiBill.json.data.findings.join(' '), /120\.00/);

  // Sensitive prompt triggers human ApprovalRequest
  const aiSensitive = await site.ask('POST', '/api/v1/enterprise/ai', {
    headers: hdrA,
    body: { agentId: 'billing_analysis', prompt: 'Please waive platform fee and issue refund immediately.' }
  });
  assert.equal(aiSensitive.status, 200, aiSensitive.text);
  assert.equal(aiSensitive.json.data.mutationsExecuted, false);
  assert.ok(aiSensitive.json.data.approvalRequest?.id?.startsWith('APR-'));

  // 7. Enterprise Partner Portal UI renders cleanly
  const uiRes = await site.ask('GET', '/en/enterprise');
  assert.equal(uiRes.status, 200);
  assert.match(uiRes.text, /Enterprise Partner Control Center/i);
});
