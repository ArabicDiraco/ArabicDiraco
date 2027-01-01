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

test('OpenAPI 3.1 documents all Next Level 04 global platform & Partner API endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  for (const p of [
    '/markets',
    '/pricing',
    '/providers/orchestrate',
    '/realtime/events',
    '/admin/partners',
    '/partner/catalog',
    '/partner/orders',
    '/partner/subscriptions',
    '/partner/webhooks',
    '/ops/ai-assistant'
  ]) {
    assert.ok(res.json.paths[p], `OpenAPI missing ${p}`);
  }
});

test('Multi-country markets default to Saudi Arabia (SA) primary launch, support AE/NL/BE/EU, and allow admin config updates', async () => {
  const pub = await site.ask('GET', '/api/v1/markets');
  assert.equal(pub.status, 200, pub.text);
  assert.equal(pub.json.data.initialLaunchMarket, 'SA');

  const codes = pub.json.data.markets.map((m) => m.countryCode);
  for (const c of ['SA', 'AE', 'NL', 'BE', 'EU', 'INTL']) {
    assert.ok(codes.includes(c), `Missing configured market ${c}`);
  }

  const sa = pub.json.data.markets.find((m) => m.countryCode === 'SA');
  assert.equal(sa.currency, 'SAR');
  assert.equal(sa.vatRatePct, 15);
  assert.equal(sa.launchStage, 'primary_launch');
  assert.equal(sa.regulatory.legalVerificationStatus, 'pending_legal_review');

  // Customer cannot mutate markets
  const denied = await site.ask('POST', '/api/v1/markets', {
    as: amal,
    body: { countryCode: 'DE', name: 'Germany', region: 'Europe', currency: 'EUR', fxRateFromUsd: 0.92, vatRatePct: 19 }
  });
  assert.equal(denied.status, 403);

  // Admin dynamically configures a new country market without code changes
  const added = await site.ask('POST', '/api/v1/markets', {
    as: admin,
    body: { countryCode: 'DE', name: 'Germany', region: 'Europe', currency: 'EUR', fxRateFromUsd: 0.92, vatRatePct: 19, languages: ['de', 'en'], defaultLanguage: 'de' }
  });
  assert.equal(added.status, 200, added.text);
  assert.equal(added.json.data.market.countryCode, 'DE');
  assert.equal(added.json.data.market.vatRatePct, 19);
});

test('Centralized Global Pricing Engine computes consistent multi-currency VAT, promos, and hides wholesale margin from retail callers', async () => {
  // Public retail quote for Saudi Arabia (15% VAT + KSA2026 12% promo)
  const retailSa = await site.ask('POST', '/api/v1/pricing', {
    body: { market: 'SA', tier: 'reseller_gold', quantity: 2, promoCode: 'KSA2026' }
  });
  assert.equal(retailSa.status, 200, retailSa.text);
  const q = retailSa.json.data.quote;
  // Public caller attempting to self-assign reseller_gold MUST be downgraded to retail
  assert.equal(q.tier, 'retail');
  assert.equal(q.currency, 'SAR');
  assert.equal(q.vatRatePct, 15);
  assert.equal(q.promoCode, 'KSA2026');
  assert.ok(q.promoDiscountLocalMinor > 0);
  assert.equal(q.totalLocalMinor, q.taxableLocalMinor + q.taxLocalMinor);
  assert.equal(q.wholesale, undefined, 'Wholesale cost/margin must never leak to public callers');

  // Admin quote gets reseller tier & wholesale margin visibility
  const adminNl = await site.ask('POST', '/api/v1/pricing', {
    as: admin,
    body: { market: 'NL', tier: 'reseller_gold', quantity: 1 }
  });
  assert.equal(adminNl.status, 200, adminNl.text);
  assert.equal(adminNl.json.data.quote.currency, 'EUR');
  assert.equal(adminNl.json.data.quote.vatRatePct, 21);
  assert.equal(adminNl.json.data.quote.tier, 'reseller_gold');
  assert.ok(adminNl.json.data.quote.wholesale.estimatedWholesaleUsdCents > 0);
});

test('Global Product Catalog enriches /api/v1/packages?market=SA while preserving legacy /api/v1/packages compatibility', async () => {
  // Legacy call (no market query) preserves original /api/v1/plans format
  const legacy = await site.ask('GET', '/api/v1/packages');
  assert.equal(legacy.status, 200, legacy.text);
  assert.ok(Array.isArray(legacy.json.data.plans));

  // Global enriched call for Saudi Arabia + eSIM category
  const t0 = performance.now();
  const cold = await site.ask('GET', '/api/v1/packages?market=SA&category=esim');
  const coldMs = performance.now() - t0;
  assert.equal(cold.status, 200, cold.text);
  assert.equal(cold.json.data.market.countryCode, 'SA');
  assert.equal(cold.json.data.market.currency, 'SAR');
  assert.equal(cold.json.data.supportedCategories.length, 10);
  assert.ok(cold.json.data.products.length >= 1);
  assert.ok(cold.json.data.products[0].networkOperators.includes('STC'));
  assert.equal(cold.json.data.products[0].pricing.currency, 'SAR');

  // Second call hits fastCache
  const t1 = performance.now();
  const warm = await site.ask('GET', '/api/v1/packages?market=SA&category=esim');
  const warmMs = performance.now() - t1;
  assert.equal(warm.status, 200);
  assert.ok(warmMs <= coldMs + 50, `Expected fast cached response (cold=${coldMs.toFixed(1)}ms, warm=${warmMs.toFixed(1)}ms)`);
});

test('Intelligent Provider Orchestrator enforces capability compatibility and active-transaction locking', async () => {
  // Local number category disqualifies eSIM-only providers (firsty, miragetel, zetexa)
  const localNum = await site.ask('POST', '/api/v1/providers/orchestrate', {
    as: admin,
    body: { countryCode: 'NL', category: 'local_number', commercialPriority: 'highest_reliability' }
  });
  assert.equal(localNum.status, 200, localNum.text);
  assert.equal(localNum.json.data.lockedToActiveTransaction, false);
  const firstyCand = localNum.json.data.candidates.find((c) => c.providerId === 'firsty');
  assert.equal(firstyCand.eligible, false);
  assert.match(firstyCand.disqualificationReason, /does not support/i);
  assert.ok(['mock', 'telnyx'].includes(localNum.json.data.selectedProviderId));

  // Active customer transaction locks provider and refuses mid-transaction switch
  const locked = await site.ask('POST', '/api/v1/providers/orchestrate', {
    as: admin,
    body: {
      countryCode: 'SA',
      category: 'esim',
      activeTransactionId: 'tx_live_9911',
      currentTransactionProvider: 'firsty'
    }
  });
  assert.equal(locked.status, 200, locked.text);
  assert.equal(locked.json.data.lockedToActiveTransaction, true);
  assert.equal(locked.json.data.selectedProviderId, 'firsty');
});

test('Partner & Reseller API enforces SHA-256 scoped keys, SSRF webhook guard, idempotent ordering, and strict isolation from Admin APIs', async () => {
  // Admin creates partner and receives one-time API key
  const created = await site.ask('POST', '/api/v1/admin/partners', {
    as: admin,
    body: {
      name: 'Gulf Travel Reseller LLC',
      contactEmail: 'ops@gulftravel.example',
      tier: 'reseller_silver',
      monthlyQuota: 5000,
      whiteLabelBrand: 'GulfSIM',
      sandbox: true
    }
  });
  assert.equal(created.status, 201, created.text);
  const apiKey = created.json.data.apiKey;
  assert.ok(apiKey.startsWith('tbp_test_'));

  // Partner listing never exposes raw API key
  const listed = await site.ask('GET', '/api/v1/admin/partners', { as: admin });
  assert.equal(listed.status, 200);
  assert.ok(!listed.text.includes(apiKey), 'Raw partner API key must never be returned after creation');

  const partnerHeaders = { authorization: `Bearer ${apiKey}` };

  // SECURITY: Partner key MUST NEVER gain access to internal Admin or Ops APIs
  for (const internal of ['/api/v1/admin', '/api/v1/admin/partners', '/api/v1/ops']) {
    const blocked = await site.ask('GET', internal, { headers: partnerHeaders });
    assert.equal(blocked.status, 403, `Partner key must be blocked from ${internal}, got ${blocked.status}`);
  }

  // Partner fetches silver-tier catalog for Saudi Arabia
  const cat = await site.ask('GET', '/api/v1/partner/catalog?market=SA', { headers: partnerHeaders });
  assert.equal(cat.status, 200, cat.text);
  assert.equal(cat.json.data.partner.tier, 'reseller_silver');
  assert.equal(cat.json.data.products[0].pricing.tier, 'reseller_silver');
  const planId = cat.json.data.products[0].id;

  // Partner places idempotent eSIM order
  const orderBody = { planId, market: 'SA', quantity: 1, externalRef: 'GULF-ORD-1001' };
  const o1 = await site.ask('POST', '/api/v1/partner/orders', {
    headers: { ...partnerHeaders, 'idempotency-key': 'partner_idem_key_1001' },
    body: orderBody
  });
  assert.equal(o1.status, 201, o1.text);
  assert.ok(o1.json.data.order.iccid.startsWith('8996600'));
  assert.equal(o1.json.data.order.currency, 'SAR');

  // Replaying same Idempotency-Key returns same order without duplicate provisioning
  const o2 = await site.ask('POST', '/api/v1/partner/orders', {
    headers: { ...partnerHeaders, 'idempotency-key': 'partner_idem_key_1001' },
    body: orderBody
  });
  assert.equal(o2.status, 201);
  assert.equal(o2.headers.get('x-idempotent-replayed'), 'true');
  assert.equal(o2.json.data.order.id, o1.json.data.order.id);

  // Partner subscription lifecycle transition (suspend -> reactivate -> cancel -> refuse renew)
  const subId = o1.json.data.order.id;
  const susp = await site.ask('POST', '/api/v1/partner/subscriptions', {
    headers: partnerHeaders,
    body: { subscriptionId: subId, action: 'suspend', note: 'Customer requested pause' }
  });
  assert.equal(susp.status, 200, susp.text);
  assert.equal(susp.json.data.lifecycleState, 'suspended');

  const react = await site.ask('POST', '/api/v1/partner/subscriptions', {
    headers: partnerHeaders,
    body: { subscriptionId: subId, action: 'reactivate' }
  });
  assert.equal(react.status, 200, react.text);
  assert.equal(react.json.data.lifecycleState, 'active');

  // Partner webhook SSRF protection: blocks localhost / cloud metadata, accepts HTTPS public URL
  const ssrfBlocked = await site.ask('POST', '/api/v1/partner/webhooks', {
    headers: partnerHeaders,
    body: { webhookUrl: 'http://169.254.169.254/latest/meta-data/' }
  });
  assert.equal(ssrfBlocked.status, 400, ssrfBlocked.text);
  assert.equal(ssrfBlocked.json.error.code, 'INVALID_WEBHOOK_URL');

  const whOk = await site.ask('POST', '/api/v1/partner/webhooks', {
    headers: partnerHeaders,
    body: { webhookUrl: 'https://webhooks.gulftravel.example/telebey' }
  });
  assert.equal(whOk.status, 200, whOk.text);
  assert.equal(whOk.json.data.webhookUrl, 'https://webhooks.gulftravel.example/telebey');

  // Real-time event bus captured partner provisioning & subscription transitions
  const rt = await site.ask('GET', '/api/v1/realtime/events', { as: admin });
  assert.equal(rt.status, 200, rt.text);
  assert.ok(rt.json.data.events.some((e) => e.topic === 'esim.provisioned'));
  assert.ok(rt.json.data.events.some((e) => e.topic === 'subscription.updated'));
});

test('AI Telecom Operations Assistant investigates platform state with PII masking and zero direct mutations', async () => {
  const denied = await site.ask('POST', '/api/v1/ops/ai-assistant', {
    as: amal,
    body: { queryType: 'executive_report' }
  });
  assert.equal(denied.status, 403);

  for (const queryType of ['system_health', 'failed_subscriptions', 'provider_performance', 'billing_discrepancies', 'executive_report']) {
    const res = await site.ask('POST', '/api/v1/ops/ai-assistant', {
      as: admin,
      body: { queryType, question: `Review ${queryType}` }
    });
    assert.equal(res.status, 200, `${queryType}: ${res.text}`);
    assert.equal(res.json.data.piiProtected, true);
    assert.equal(res.json.data.mutationsExecuted, false);
    assert.equal(res.json.data.permissionLevel, 'LEVEL_1_OBSERVE');
    assert.ok(res.json.data.findings.length >= 1);
  }
});
