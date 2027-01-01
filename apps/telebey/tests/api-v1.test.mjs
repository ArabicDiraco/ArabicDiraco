import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

const SCRAPE_TOKEN = 'test_prometheus_scrape_token_0123456789';

let site, amal, admin;
before(async () => {
  site = await openSite({
    env: {
      METRICS_SCRAPE_TOKEN: SCRAPE_TOKEN,
      CORS_ALLOWED_ORIGINS: 'https://app.telebey.com'
    }
  });
  amal = site.member('amal');
  admin = site.admin();
});
after(() => site?.close());

test('/api/v1/health returns standardized envelope, DB status, and X-Request-Id tracing', async () => {
  const customId = 'req_trace_test_12345';
  const res = await site.ask('GET', '/api/v1/health', { headers: { 'x-request-id': customId } });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.headers.get('x-request-id'), customId);
  assert.equal(res.headers.get('x-api-version'), 'v1');
  assert.equal(res.json.ok, true);
  assert.equal(res.json.meta.version, 'v1');
  assert.equal(res.json.meta.requestId, customId);
  assert.equal(res.json.data.status, 'healthy');
  assert.equal(res.json.data.database, 'ok');
});

test('/api/v1/openapi.json exposes valid OpenAPI 3.1.0 schema for unified endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200);
  assert.equal(res.json.openapi, '3.1.0');
  for (const path of ['/health', '/plans', '/me', '/devices', '/sims', '/orders', '/metrics']) {
    assert.ok(res.json.paths[path], `OpenAPI missing ${path}`);
  }
});

test('/api/v1/plans lists active plans with region filter and strict CORS allowlist', async () => {
  const allowed = await site.ask('GET', '/api/v1/plans?region=uae', {
    headers: { origin: 'https://app.telebey.com' }
  });
  assert.equal(allowed.status, 200, allowed.text);
  assert.equal(allowed.json.ok, true);
  assert.ok(allowed.json.data.plans.length >= 1);
  assert.equal(allowed.json.data.spn.customSpn, 'TELEBEY');
  assert.equal(allowed.json.data.spn.verified, false);
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://app.telebey.com');

  const disallowed = await site.ask('GET', '/api/v1/plans', {
    headers: { origin: 'https://evil.example.com' }
  });
  assert.equal(disallowed.headers.get('access-control-allow-origin'), null);
});

test('authenticated /api/v1/me and /api/v1/devices support iOS & Android push registration without leaking tokens', async () => {
  const unauth = await site.ask('GET', '/api/v1/me');
  assert.equal(unauth.status, 401);
  assert.equal(unauth.json.ok, false);
  assert.equal(unauth.json.error.code, 'UNAUTHORIZED');

  const reg = await site.ask('POST', '/api/v1/devices', {
    as: amal,
    body: {
      deviceId: 'iphone-amal-01',
      platform: 'ios',
      pushProvider: 'apns',
      pushToken: 'apns_secret_device_token_xyz123',
      deviceName: 'Amal iPhone 16 Pro',
      osVersion: 'iOS 18.2',
      appVersion: '2.1.0'
    }
  });
  assert.equal(reg.status, 201, reg.text);
  assert.equal(reg.json.ok, true);
  assert.equal(reg.json.data.device.id, 'iphone-amal-01');
  assert.equal(reg.json.data.device.hasPushToken, true);
  assert.ok(!reg.text.includes('apns_secret_device_token_xyz123'), 'Raw push token must never be returned');

  const me = await site.ask('GET', '/api/v1/me', { as: amal });
  assert.equal(me.status, 200, me.text);
  assert.equal(me.json.data.user.email, amal.email);
  assert.equal(me.json.data.summary.registeredMobileDevices, 1);
  assert.ok(!me.text.includes('apns_secret_device_token_xyz123'));

  const del = await site.ask('DELETE', '/api/v1/devices', { as: amal, body: { deviceId: 'iphone-amal-01' } });
  assert.equal(del.status, 200, del.text);
  assert.equal(del.json.data.removed, true);
});

test('/api/v1/orders enforces Idempotency-Key replay and rejects mismatched payload reuse with 409', async () => {
  const plansRes = await site.ask('GET', '/api/v1/plans');
  const firstPlan = plansRes.json.data.plans[0];
  assert.ok(firstPlan?.id);

  const idemKey = 'idem_order_test_key_0001';
  const payload = { items: [{ id: firstPlan.id, quantity: 1 }], simType: 'esim' };

  const first = await site.ask('POST', '/api/v1/orders', {
    as: amal,
    headers: { 'idempotency-key': idemKey },
    body: payload
  });
  assert.equal(first.status, 201, first.text);
  const orderId = first.json.data.order.id;
  assert.ok(orderId);

  // Exact retry replays cached order without creating a duplicate
  const retry = await site.ask('POST', '/api/v1/orders', {
    as: amal,
    headers: { 'idempotency-key': idemKey },
    body: payload
  });
  assert.equal(retry.status, 201, retry.text);
  assert.equal(retry.headers.get('x-idempotent-replayed'), 'true');
  assert.equal(retry.json.data.order.id, orderId);

  // Same key with different quantity must fail with 409 Conflict
  const conflict = await site.ask('POST', '/api/v1/orders', {
    as: amal,
    headers: { 'idempotency-key': idemKey },
    body: { items: [{ id: firstPlan.id, quantity: 2 }], simType: 'esim' }
  });
  assert.equal(conflict.status, 409, conflict.text);
  assert.equal(conflict.json.error.code, 'IDEMPOTENCY_CONFLICT');
});

test('/api/v1/metrics enforces auth and returns Prometheus 0.0.4 metrics for scrape token and Admin', async () => {
  const unauth = await site.ask('GET', '/api/v1/metrics');
  assert.equal(unauth.status, 401);

  const wrong = await site.ask('GET', '/api/v1/metrics', { headers: { authorization: 'Bearer wrong_token' } });
  assert.equal(wrong.status, 401);

  const scrape = await site.ask('GET', '/api/v1/metrics', { headers: { authorization: `Bearer ${SCRAPE_TOKEN}` } });
  assert.equal(scrape.status, 200, scrape.text);
  assert.match(scrape.text, /telebey_http_requests_total/);
  assert.match(scrape.text, /telebey_process_memory_rss_bytes/);
  assert.match(scrape.text, /telebey_auth_failures_total/);

  const asAdmin = await site.ask('GET', '/api/v1/metrics', { as: admin });
  assert.equal(asAdmin.status, 200, asAdmin.text);
});
