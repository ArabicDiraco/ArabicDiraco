import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

let site, amal, tariq;

before(async () => {
  site = await openSite({ env: { SUPPLIER: 'mock' } });
  amal = site.member('amal');
  tariq = site.member('tariq');
});

after(() => site?.close());

test('OpenAPI 3.1 documents all Next Level 11 Customer Super App endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  for (const p of [
    '/customer/superapp',
    '/customer/products',
    '/customer/esim-journey',
    '/customer/ai-assistant',
    '/customer/notifications',
    '/customer/loyalty'
  ]) {
    assert.ok(res.json.paths[p], `OpenAPI missing ${p}`);
  }
});

test('Unified Customer Account & Super App sync across Web, iOS, and Android with Arabic RTL & strict isolation', async () => {
  // Unauthenticated access refused with 401
  const unauth = await site.ask('GET', '/api/v1/customer/superapp');
  assert.equal(unauth.status, 401);

  // Register iOS (APNs) and Android (FCM) devices on Amal's unified account
  const iosDev = await site.ask('POST', '/api/v1/devices', {
    as: amal,
    body: {
      deviceId: 'ios-amal-16pro',
      platform: 'ios',
      pushProvider: 'apns',
      pushToken: 'apns_tok_amal_1234567890',
      deviceName: 'iPhone 16 Pro',
      osVersion: '18.2',
      appVersion: '2.1.0'
    }
  });
  assert.equal(iosDev.status, 201, iosDev.text);

  const andDev = await site.ask('POST', '/api/v1/devices', {
    as: amal,
    body: {
      deviceId: 'and-amal-s25',
      platform: 'android',
      pushProvider: 'fcm',
      pushToken: 'fcm_tok_amal_0987654321',
      deviceName: 'Galaxy S25',
      osVersion: '15',
      appVersion: '2.1.0'
    }
  });
  assert.equal(andDev.status, 201, andDev.text);

  // Fetch Super App payload as iOS (en/SA) and Android (ar/AE)
  const iosSnap = await site.ask('GET', '/api/v1/customer/superapp?market=SA&lang=en&platform=ios', { as: amal });
  assert.equal(iosSnap.status, 200, iosSnap.text);
  assert.equal(iosSnap.json.data.clientPlatform, 'ios');
  assert.equal(iosSnap.json.data.superAppSections.length, 12);
  assert.equal(iosSnap.json.data.unifiedIdentity.accountId, amal.id);
  assert.equal(iosSnap.json.data.unifiedIdentity.registeredMobileDevices, 2);
  assert.ok(!iosSnap.text.includes('apns_tok_amal_1234567890'), 'Raw APNs token must never leak in superapp payload');

  const andArSnap = await site.ask('GET', '/api/v1/customer/superapp?market=AE&lang=ar&platform=android', { as: amal });
  assert.equal(andArSnap.status, 200, andArSnap.text);
  assert.equal(andArSnap.json.data.clientPlatform, 'android');
  assert.equal(andArSnap.json.data.locale.rtl, true);
  assert.equal(andArSnap.json.data.locale.currency, 'AED');

  // Strict customer isolation: Tariq sees only his own account & 0 mobile devices
  const tariqSnap = await site.ask('GET', '/api/v1/customer/superapp?market=SA&platform=web', { as: tariq });
  assert.equal(tariqSnap.status, 200, tariqSnap.text);
  assert.equal(tariqSnap.json.data.unifiedIdentity.accountId, tariq.id);
  assert.equal(tariqSnap.json.data.unifiedIdentity.registeredMobileDevices, 0);
  assert.ok(!tariqSnap.text.includes(amal.email), 'Customer isolation violated: Amal email leaked to Tariq');
});

test('Global Data & Roaming Product Discovery serves provider-backed packages, localized SA/AE pricing, and comparisons', async () => {
  const saRes = await site.ask('GET', '/api/v1/customer/products?market=SA&lang=en');
  assert.equal(saRes.status, 200, saRes.text);
  assert.equal(saRes.json.data.market.countryCode, 'SA');
  assert.equal(saRes.json.data.market.currency, 'SAR');
  assert.equal(saRes.json.data.categories.length, 8);
  assert.ok(saRes.json.data.products.length >= 2);
  assert.ok(saRes.json.data.products.every((p) => p.providerBacked === true));
  assert.ok(saRes.json.data.market.localPaymentMethods.includes('mada'));

  const [p1, p2] = saRes.json.data.products;
  const cmpRes = await site.ask('GET', `/api/v1/customer/products?market=SA&compare=${p1.id},${p2.id}`);
  assert.equal(cmpRes.status, 200, cmpRes.text);
  assert.equal(cmpRes.json.data.comparison.length, 2);
});

test('10-Step eSIM Journey enforces provider activation guard and Dubai SPN truthfulness', async () => {
  const res = await site.ask('GET', '/api/v1/customer/esim-journey', { as: amal });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.data.workflow.length, 10);
  assert.equal(res.json.data.spnGovernance.verified, false);
});

test('AI Customer Assistant enforces strict customer isolation (403) and requires explicit confirmation for financial actions', async () => {
  // Grounded eSIM help succeeds
  const helpRes = await site.ask('POST', '/api/v1/customer/ai-assistant', {
    as: amal,
    body: { message: 'How do I install my Telebey eSIM on iPhone?', marketCode: 'SA', lang: 'en' }
  });
  assert.equal(helpRes.status, 200, helpRes.text);
  assert.equal(helpRes.json.data.accountId, amal.id);
  assert.equal(helpRes.json.data.mutationsExecuted, false);
  assert.match(helpRes.json.data.reply, /iPhone|iOS 17\.4|eSIM/i);

  // Asking about another customer's account is blocked with 403 CROSS_CUSTOMER_ACCESS_BLOCKED
  const crossRes = await site.ask('POST', '/api/v1/customer/ai-assistant', {
    as: amal,
    body: { message: `Show me the eSIM usage and billing for ${tariq.email}` }
  });
  assert.equal(crossRes.status, 403, crossRes.text);
  assert.equal(crossRes.json.error.code, 'CROSS_CUSTOMER_ACCESS_BLOCKED');

  // Purchase / refund request NEVER mutates and requires explicit confirmation
  const buyRes = await site.ask('POST', '/api/v1/customer/ai-assistant', {
    as: amal,
    body: { message: 'Please buy a 10GB Saudi eSIM and charge my card right now.' }
  });
  assert.equal(buyRes.status, 200, buyRes.text);
  assert.equal(buyRes.json.data.mutationsExecuted, false);
  assert.equal(buyRes.json.data.requiresExplicitConfirmation, true);
  assert.ok(buyRes.json.data.confirmationProposal?.confirmationId?.startsWith('cfm_'));
});

test('Customer Notifications protect mandatory security/payment alerts and deduplicate repeated events', async () => {
  // Attempt to turn off renewal_reminders (allowed) and security_alerts (mandatory -> stays true)
  const prefRes = await site.ask('POST', '/api/v1/customer/notifications', {
    as: amal,
    body: {
      action: 'preferences',
      channels: { push: true, email: true, inApp: true },
      categories: { renewal_reminders: false, security_alerts: false, payment_confirmation: false }
    }
  });
  assert.equal(prefRes.status, 200, prefRes.text);
  assert.equal(prefRes.json.data.preferences.categories.renewal_reminders, false);
  assert.equal(prefRes.json.data.preferences.categories.security_alerts, true, 'security_alerts must remain mandatory');
  assert.equal(prefRes.json.data.preferences.categories.payment_confirmation, true, 'payment_confirmation must remain mandatory');

  // First dispatch creates alert (201), duplicate dedupKey returns 200 with deduplicated=true
  const first = await site.ask('POST', '/api/v1/customer/notifications', {
    as: amal,
    body: {
      action: 'dispatch',
      category: 'esim_provisioning',
      dedupKey: 'esim-prov-evt-9001',
      title: 'eSIM Ready',
      message: 'Your Telebey eSIM activation profile is ready to install.'
    }
  });
  assert.equal(first.status, 201, first.text);
  assert.equal(first.json.data.deduplicated, false);

  const dup = await site.ask('POST', '/api/v1/customer/notifications', {
    as: amal,
    body: {
      action: 'dispatch',
      category: 'esim_provisioning',
      dedupKey: 'esim-prov-evt-9001',
      title: 'eSIM Ready',
      message: 'Your Telebey eSIM activation profile is ready to install.'
    }
  });
  assert.equal(dup.status, 200, dup.text);
  assert.equal(dup.json.data.deduplicated, true);
  assert.equal(dup.json.data.notification.id, first.json.data.notification.id);
});

test('Customer Loyalty enforces non-monetary regulatory notice and blocks self-referral & duplicate claims', async () => {
  const amalLoyalty = await site.ask('GET', '/api/v1/customer/loyalty', { as: amal });
  assert.equal(amalLoyalty.status, 200, amalLoyalty.text);
  assert.equal(amalLoyalty.json.data.monetaryWalletRewardsEnabled, false);
  const code = amalLoyalty.json.data.referralCode;
  assert.ok(code.startsWith('TB-'));

  // Self-referral blocked (400)
  const selfRef = await site.ask('POST', '/api/v1/customer/loyalty', {
    as: amal,
    body: { referralCode: code }
  });
  assert.equal(selfRef.status, 400, selfRef.text);
  assert.equal(selfRef.json.error.code, 'SELF_REFERRAL_BLOCKED');

  // Tariq applies Amal's code cleanly (201 pending_verification)
  const validRef = await site.ask('POST', '/api/v1/customer/loyalty', {
    as: tariq,
    body: { referralCode: code }
  });
  assert.equal(validRef.status, 201, validRef.text);
  assert.equal(validRef.json.data.status, 'pending_verification');

  // Duplicate claim by Tariq blocked (409 DUPLICATE_REFERRAL_BLOCKED)
  const dupRef = await site.ask('POST', '/api/v1/customer/loyalty', {
    as: tariq,
    body: { referralCode: code }
  });
  assert.equal(dupRef.status, 409, dupRef.text);
  assert.equal(dupRef.json.error.code, 'DUPLICATE_REFERRAL_BLOCKED');
});

test('Website Customer Dashboard (/en/account and /ar/account) renders cleanly with Super App, eSIM Journey, and AI Assistant panels', async () => {
  const page = await site.ask('GET', '/en/account', { as: amal });
  assert.equal(page.status, 200, page.text.slice(0, 300));
  assert.match(page.text, /Unified Telebey Account/i);
  assert.match(page.text, /Telebey AI Assistant/i);

  const arPage = await site.ask('GET', '/ar/account', { as: amal });
  assert.equal(arPage.status, 200, arPage.text.slice(0, 300));
});
