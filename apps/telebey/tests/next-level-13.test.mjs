import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

let site, admin;

before(async () => {
  site = await openSite({ env: { SUPPLIER: 'mock' } });
  admin = site.admin();
});

after(() => site?.close());

test('OpenAPI 3.1 documents all Next Level 13 Global Telecom Marketplace & Wholesale Exchange endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  for (const p of [
    '/marketplace/suppliers',
    '/marketplace/products',
    '/marketplace/quotes',
    '/marketplace/routing',
    '/marketplace/orders',
    '/marketplace/analytics',
    '/marketplace/ai'
  ]) {
    assert.ok(res.json.paths[p], `OpenAPI missing ${p}`);
  }
});

test('End-to-end Wholesale Exchange: Supplier KYB gate, Coverage Honesty, Price Versioning, Smart Routing, Double-Entry Settlement & 9-Agent AI', async () => {
  // 1. Register Supplier A (lower wholesale price) and Supplier B (highest quality) — both start pending_verification
  const regA = await site.ask('POST', '/api/v1/marketplace/suppliers', {
    body: {
      companyName: 'Gulf eSIM Wholesale',
      category: 'esim_provider',
      contactEmail: 'noc@gulf-esim.example',
      licenseRef: 'CST-WHOLESALE-2026-01',
      supportedCountries: ['SA', 'AE'],
      apiBaseUrl: 'https://api.gulf-esim.example',
      uptimePct: 99.1,
      activationSuccessPct: 97.2,
      avgLatencyMs: 260
    }
  });
  assert.equal(regA.status, 201, regA.text);
  const supA = regA.json.data.supplier;
  assert.equal(supA.status, 'pending_verification');

  // Unverified supplier CANNOT get API key or publish offers
  const keyBlocked = await site.ask('POST', '/api/v1/marketplace/suppliers', {
    as: admin,
    body: { action: 'issue_key', supplierId: supA.id, keyName: 'Too Early' }
  });
  assert.equal(keyBlocked.status, 403);
  assert.equal(keyBlocked.json.error.code, 'SUPPLIER_NOT_VERIFIED');

  const pubBlocked = await site.ask('POST', '/api/v1/marketplace/products', {
    as: admin,
    body: {
      supplierId: supA.id,
      categoryGroup: 'esim',
      subcategory: 'country_esim',
      name: 'Unverified Offer',
      countryCoverage: ['SA'],
      wholesalePriceMinor: 500
    }
  });
  assert.equal(pubBlocked.status, 403);

  // Register Supplier B (higher quality/reliability)
  const regB = await site.ask('POST', '/api/v1/marketplace/suppliers', {
    body: {
      companyName: 'EuroTier 5G Carrier',
      category: 'mno',
      contactEmail: 'wholesale@eurotier.example',
      licenseRef: 'TDRA-MNO-2026-09',
      supportedCountries: ['SA', 'AE', 'NL', 'BE'],
      uptimePct: 99.98,
      activationSuccessPct: 99.7,
      avgLatencyMs: 65
    }
  });
  assert.equal(regB.status, 201, regB.text);
  const supB = regB.json.data.supplier;

  // Super Admin verifies both suppliers and issues SHA-256 Supplier API keys
  await site.ask('POST', '/api/v1/marketplace/suppliers', { as: admin, body: { action: 'review', supplierId: supA.id, status: 'verified' } });
  await site.ask('POST', '/api/v1/marketplace/suppliers', { as: admin, body: { action: 'review', supplierId: supB.id, status: 'verified' } });

  const keyARes = await site.ask('POST', '/api/v1/marketplace/suppliers', {
    as: admin,
    body: { action: 'issue_key', supplierId: supA.id, keyName: 'Gulf Prod Key' }
  });
  assert.equal(keyARes.status, 201, keyARes.text);
  const supKeyA = keyARes.json.data.apiKey;
  assert.ok(supKeyA.startsWith('tbsup_'));

  const keyBRes = await site.ask('POST', '/api/v1/marketplace/suppliers', {
    as: admin,
    body: { action: 'issue_key', supplierId: supB.id, keyName: 'EuroTier Prod Key' }
  });
  const supKeyB = keyBRes.json.data.apiKey;

  // 2. Coverage Honesty Guard: Supplier A cannot advertise JP (not in supportedCountries)
  const badCov = await site.ask('POST', '/api/v1/marketplace/products', {
    headers: { authorization: `Bearer ${supKeyA}` },
    body: {
      categoryGroup: 'esim',
      subcategory: 'country_esim',
      name: 'Fake Japan eSIM',
      countryCoverage: ['JP'],
      wholesalePriceMinor: 500
    }
  });
  assert.equal(badCov.status, 400);
  assert.equal(badCov.json.error.code, 'UNVERIFIED_SUPPLIER_COVERAGE');

  // Publish verified SA offers from both suppliers
  const pubA = await site.ask('POST', '/api/v1/marketplace/products', {
    headers: { authorization: `Bearer ${supKeyA}` },
    body: {
      categoryGroup: 'esim',
      subcategory: 'country_esim',
      name: 'KSA 10GB Wholesale eSIM',
      countryCoverage: ['SA'],
      networkCoverage: ['stc', 'Mobily'],
      technologies: ['4G_LTE', '5G_NSA'],
      dataAllowanceMb: 10240,
      validityDays: 30,
      wholesalePriceMinor: 500,
      currency: 'EUR',
      minOrderQty: 10,
      availableUnits: 5000
    }
  });
  assert.equal(pubA.status, 201, pubA.text);
  const prodA = pubA.json.data.product;

  // Update wholesale price -> increments priceVersion to 2 with audit trail
  const updA = await site.ask('POST', '/api/v1/marketplace/products', {
    headers: { authorization: `Bearer ${supKeyA}` },
    body: { action: 'update_price', productId: prodA.id, newWholesalePriceMinor: 480, reason: 'Q1 carrier rate reduction' }
  });
  assert.equal(updA.status, 200, updA.text);
  assert.equal(updA.json.data.product.priceVersion, 2);

  const histRes = await site.ask('GET', `/api/v1/marketplace/products?priceHistoryFor=${prodA.id}`, { as: admin });
  assert.equal(histRes.status, 200);
  assert.equal(histRes.json.data.count, 2);

  const pubB = await site.ask('POST', '/api/v1/marketplace/products', {
    headers: { authorization: `Bearer ${supKeyB}` },
    body: {
      categoryGroup: 'esim',
      subcategory: 'country_esim',
      name: 'KSA Tier-1 5G SA 10GB eSIM',
      countryCoverage: ['SA', 'AE'],
      networkCoverage: ['stc', 'du'],
      technologies: ['5G_SA', '5G_NSA'],
      dataAllowanceMb: 10240,
      validityDays: 30,
      wholesalePriceMinor: 650,
      currency: 'EUR',
      minOrderQty: 5,
      availableUnits: 8000
    }
  });
  assert.equal(pubB.status, 201, pubB.text);

  // Buyer/public product search hides confidential supplierWholesalePriceMinor
  const buyerSearch = await site.ask('GET', '/api/v1/marketplace/products?country=SA&category=esim');
  assert.equal(buyerSearch.status, 200, buyerSearch.text);
  assert.equal(buyerSearch.json.data.count, 2);
  assert.equal(buyerSearch.json.data.products[0].supplierWholesalePriceMinor, undefined, 'Confidential wholesale price leaked to buyer!');

  // 3. Wholesale Quotation Engine: MOQ, Negative Margin Guard, Volume Discount & FX
  const belowMoq = await site.ask('POST', '/api/v1/marketplace/quotes', { body: { productId: prodA.id, quantity: 2 } });
  assert.equal(belowMoq.status, 400);
  assert.equal(belowMoq.json.error.code, 'BELOW_MOQ');

  const negMargin = await site.ask('POST', '/api/v1/marketplace/quotes', {
    body: { productId: prodA.id, quantity: 100, platformMarginPct: -15 }
  });
  assert.equal(negMargin.status, 400);
  assert.equal(negMargin.json.error.code, 'NEGATIVE_MARGIN_BLOCKED');

  const goodQuote = await site.ask('POST', '/api/v1/marketplace/quotes', {
    body: { productId: prodA.id, quantity: 100, targetCurrency: 'SAR', commercialModel: 'volume_tiered' }
  });
  assert.equal(goodQuote.status, 200, goodQuote.text);
  assert.equal(goodQuote.json.data.quote.volumeDiscountPct, 5);
  assert.equal(goodQuote.json.data.quote.currency, 'SAR');
  assert.equal(goodQuote.json.data.quote.confidentialBreakdown, undefined);

  // 4. Smart Provider Routing (lowest_cost vs best_quality + active subscription protection)
  const routeCost = await site.ask('POST', '/api/v1/marketplace/routing', {
    body: { country: 'SA', categoryGroup: 'esim', policy: 'lowest_cost' }
  });
  assert.equal(routeCost.status, 200);
  assert.equal(routeCost.json.data.selectedPrimary.supplierId, supA.id);
  assert.equal(routeCost.json.data.activeSubscriptionProtected, true);
  assert.equal(routeCost.json.data.autoRerouteActiveSubscribers, false);

  const routeQual = await site.ask('POST', '/api/v1/marketplace/routing', {
    body: { country: 'SA', categoryGroup: 'esim', policy: 'best_quality' }
  });
  assert.equal(routeQual.status, 200);
  assert.equal(routeQual.json.data.selectedPrimary.supplierId, supB.id);

  // 5. Idempotent Bulk Order (starts pending — NEVER completed) + Verified Double-Entry Settlement
  const buyerTenantRes = await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: { action: 'create', companyName: 'Global Travel Buyer Co', contactEmail: 'buy@travel-buyer.example', countryCode: 'AE' }
  });
  const buyerTenant = buyerTenantRes.json.data.tenant;
  await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: { action: 'governance', tenantId: buyerTenant.tenantId, status: 'active' }
  });
  const buyerKeyRes = await site.ask('POST', '/api/v1/enterprise/tenants', {
    as: admin,
    body: { action: 'issue_key', tenantId: buyerTenant.tenantId, keyName: 'Buyer Key', environment: 'production' }
  });
  const buyerKey = buyerKeyRes.json.data.apiKey;

  const ordKey = 'mkt-bulk-order-2026-12-30-a1';
  const order1 = await site.ask('POST', '/api/v1/marketplace/orders', {
    headers: { authorization: `Bearer ${buyerKey}`, 'idempotency-key': ordKey },
    body: { productId: prodA.id, quantity: 100, targetCurrency: 'EUR', commercialModel: 'volume_tiered' }
  });
  assert.equal(order1.status, 201, order1.text);
  assert.equal(order1.json.data.order.paymentStatus, 'pending');
  assert.equal(order1.json.data.order.provisioningStatus, 'awaiting_payment');
  assert.equal(order1.json.data.order.supplierWholesaleTotalMinor, undefined, 'Buyer must not see supplier wholesale total');

  // Replay returns identical order
  const orderReplay = await site.ask('POST', '/api/v1/marketplace/orders', {
    headers: { authorization: `Bearer ${buyerKey}`, 'idempotency-key': ordKey },
    body: { productId: prodA.id, quantity: 100, targetCurrency: 'EUR' }
  });
  assert.equal(orderReplay.status, 200);
  assert.equal(orderReplay.json.data.replayed, true);
  assert.equal(orderReplay.json.data.order.id, order1.json.data.order.id);

  // Before settlement confirmation, analytics counts volume as PENDING, zero confirmed revenue
  const preAnalytics = await site.ask('GET', '/api/v1/marketplace/analytics', { as: admin });
  assert.equal(preAnalytics.status, 200);
  assert.equal(preAnalytics.json.data.orders.confirmedTransactionVolumeMinor, 0);
  assert.ok(preAnalytics.json.data.orders.pendingTransactionVolumeMinor > 0);

  // Confirm settlement -> posts balanced double-entry journal & flips to paid/provisioned
  const settleRes = await site.ask('POST', '/api/v1/marketplace/orders', {
    as: admin,
    body: { action: 'confirm_settlement', orderId: order1.json.data.order.id }
  });
  assert.equal(settleRes.status, 200, settleRes.text);
  assert.equal(settleRes.json.data.order.paymentStatus, 'paid');
  assert.equal(settleRes.json.data.order.provisioningStatus, 'provisioned');
  assert.ok(settleRes.json.data.order.settlementJournalId);

  const ledger = await site.ask('GET', '/api/v1/finance/ledger', { as: admin });
  assert.equal(ledger.json.data.trialBalance.allCurrenciesBalanced, true);

  const postAnalytics = await site.ask('GET', '/api/v1/marketplace/analytics', { as: admin });
  assert.ok(postAnalytics.json.data.orders.confirmedPlatformRevenueMinor > 0);
  assert.ok(postAnalytics.json.data.orders.confirmedSupplierPayableMinor > 0);

  // 6. 9-Agent Marketplace AI + Human Approval Gate
  const aiList = await site.ask('GET', '/api/v1/marketplace/ai');
  assert.equal(aiList.status, 200);
  assert.equal(aiList.json.data.count, 9);

  const aiProc = await site.ask('POST', '/api/v1/marketplace/ai', {
    as: admin,
    body: { agentId: 'procurement', country: 'SA', prompt: 'Recommend optimal KSA sourcing and failover suppliers.' }
  });
  assert.equal(aiProc.status, 200, aiProc.text);
  assert.equal(aiProc.json.data.mutationsExecuted, false);
  assert.ok(aiProc.json.data.dataSources.length >= 2);
  assert.equal(aiProc.json.data.confidence, 'high');

  const aiSens = await site.ask('POST', '/api/v1/marketplace/ai', {
    as: admin,
    body: { agentId: 'settlement_analysis', country: 'SA', prompt: 'Approve supplier and release funds payout immediately.' }
  });
  assert.equal(aiSens.status, 200, aiSens.text);
  assert.equal(aiSens.json.data.mutationsExecuted, false);
  assert.ok(aiSens.json.data.approvalRequest?.id?.startsWith('APR-'));

  // 7. Wholesale Exchange UI renders cleanly
  const uiRes = await site.ask('GET', '/en/marketplace');
  assert.equal(uiRes.status, 200);
  assert.match(uiRes.text, /Wholesale Telecom Exchange/i);
});
