import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

const SCRAPE_TOKEN = 'test_nl02_scrape_token_9876543210';
const MOCK_WEBHOOK_SECRET = 'test_nl02_mock_webhook_secret_abcdef';

let site, amal, admin;

function signWebhook(rawBody, timestampSec, secret = MOCK_WEBHOOK_SECRET) {
  const sig = createHmac('sha256', secret).update(`${timestampSec}.${rawBody}`).digest('hex');
  return `sha256=${sig}`;
}

before(async () => {
  site = await openSite({
    env: {
      SUPPLIER: 'mock',
      MOCK_WEBHOOK_SECRET,
      METRICS_SCRAPE_TOKEN: SCRAPE_TOKEN
    }
  });
  amal = site.member('amal');
  admin = site.admin();
});

after(() => site?.close());

test('OpenAPI 3.1 documents all 14 /api/v1 domain groups', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.openapi, '3.1.0');
  const requiredPaths = [
    '/auth',
    '/users',
    '/accounts',
    '/subscriptions',
    '/esim',
    '/sim',
    '/numbers',
    '/packages',
    '/usage',
    '/billing',
    '/payments',
    '/providers',
    '/providers/webhooks/{provider}',
    '/notifications',
    '/admin'
  ];
  for (const p of requiredPaths) {
    assert.ok(res.json.paths[p], `OpenAPI 3.1 missing required domain path ${p}`);
  }
});

test('all 14 /api/v1 domain endpoints enforce auth, RBAC, and standardized envelopes', async () => {
  // Public catalog & status routes
  for (const pub of ['/api/v1/packages', '/api/v1/payments', '/api/v1/auth']) {
    const r = await site.ask('GET', pub);
    assert.equal(r.status, 200, `${pub}: ${r.text}`);
    assert.equal(r.json.ok, true);
    assert.equal(r.json.meta.version, 'v1');
    assert.ok(r.headers.get('x-request-id'));
  }

  // Protected customer endpoints reject anonymous callers with 401
  const customerRoutes = [
    '/api/v1/users',
    '/api/v1/accounts',
    '/api/v1/subscriptions',
    '/api/v1/esim',
    '/api/v1/sim',
    '/api/v1/numbers',
    '/api/v1/usage',
    '/api/v1/billing',
    '/api/v1/notifications'
  ];
  for (const route of customerRoutes) {
    const anon = await site.ask('GET', route);
    assert.equal(anon.status, 401, `${route} must require auth, got ${anon.status}`);
    assert.equal(anon.json.ok, false);
    assert.equal(anon.json.error.code, 'UNAUTHORIZED');

    const ok = await site.ask('GET', route, { as: amal });
    assert.equal(ok.status, 200, `${route} as customer failed: ${ok.text}`);
    assert.equal(ok.json.ok, true);
  }

  // Customer /api/v1/auth returns CUSTOMER role & scoped permissions
  const authMe = await site.ask('GET', '/api/v1/auth', { as: amal });
  assert.equal(authMe.status, 200, authMe.text);
  assert.equal(authMe.json.data.authenticated, true);
  assert.equal(authMe.json.data.role, 'CUSTOMER');
  assert.ok(Array.isArray(authMe.json.data.permissions) && authMe.json.data.permissions.length > 0);

  // Least-privilege RBAC: CUSTOMER is blocked from /api/v1/admin and /api/v1/providers
  for (const privileged of ['/api/v1/admin', '/api/v1/providers']) {
    const denied = await site.ask('GET', privileged, { as: amal });
    assert.equal(denied.status, 403, `${privileged} must reject CUSTOMER with 403, got ${denied.status}`);
    assert.equal(denied.json.error.code, 'FORBIDDEN');
  }
});

test('MockTelecomProvider & /api/v1/providers report capabilities, healthCheck, and unverified Dubai SPN gate', async () => {
  const res = await site.ask('GET', '/api/v1/providers?health=1', { as: admin });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.ok, true);

  const { activeProvider, health, spn, catalog } = res.json.data;
  assert.equal(activeProvider.id, 'mock');
  assert.equal(activeProvider.sandbox, true);
  assert.equal(activeProvider.capabilities.provisionEsim, true);
  assert.equal(activeProvider.capabilities.suspendService, true);
  assert.equal(activeProvider.capabilities.processWebhook, true);

  assert.equal(health.healthy, true);
  assert.equal(health.providerId, 'mock');
  assert.equal(health.circuit.state, 'CLOSED');

  // SPN must remain unverified until real Dubai du & Etisalat eSIM tests pass
  assert.equal(spn.customSpn, 'TELEBEY');
  assert.equal(spn.verified, false);
  assert.ok(Array.isArray(catalog) && catalog.length >= 5);
});

test('centralized webhook engine enforces HMAC-SHA256, 5-min replay protection, deduplication, and async job enqueueing', async () => {
  // Unknown source -> 404
  const unknown = await site.ask('POST', '/api/v1/providers/webhooks/nonexistent', { body: { id: 'x' } });
  assert.equal(unknown.status, 404, unknown.text);
  assert.equal(unknown.json.error.code, 'UNKNOWN_WEBHOOK_SOURCE');

  const payload = JSON.stringify({ eventId: 'evt_mock_001', type: 'esim.activated', iccid: '8997100123456789012' });
  const nowSec = Math.floor(Date.now() / 1000);

  // Missing signature -> 401
  const missingSig = await site.ask('POST', '/api/v1/providers/webhooks/mock', {
    headers: { 'content-type': 'application/json' },
    raw: payload
  });
  assert.equal(missingSig.status, 401, missingSig.text);
  assert.equal(missingSig.json.error.code, 'WEBHOOK_SIGNATURE_INVALID');

  // Bad signature -> 401
  const badSig = await site.ask('POST', '/api/v1/providers/webhooks/mock', {
    headers: {
      'content-type': 'application/json',
      'x-webhook-timestamp': String(nowSec),
      'x-webhook-signature': 'sha256=0000000000000000000000000000000000000000000000000000000000000000'
    },
    raw: payload
  });
  assert.equal(badSig.status, 401, badSig.text);

  // Stale timestamp (10 minutes old) -> 401 replay protection
  const staleTs = nowSec - 600;
  const stale = await site.ask('POST', '/api/v1/providers/webhooks/mock', {
    headers: {
      'content-type': 'application/json',
      'x-webhook-timestamp': String(staleTs),
      'x-webhook-signature': signWebhook(payload, staleTs)
    },
    raw: payload
  });
  assert.equal(stale.status, 401, stale.text);
  assert.match(stale.json.error.message, /replay/i);

  // Valid signed webhook -> 202 accepted + async job enqueued
  const validSig = signWebhook(payload, nowSec);
  const first = await site.ask('POST', '/api/v1/providers/webhooks/mock', {
    headers: {
      'content-type': 'application/json',
      'x-webhook-timestamp': String(nowSec),
      'x-webhook-signature': validSig
    },
    raw: payload
  });
  assert.equal(first.status, 202, first.text);
  assert.equal(first.json.data.accepted, true);
  assert.equal(first.json.data.duplicate, false);
  assert.equal(first.json.data.eventId, 'evt_mock_001');
  assert.ok(first.json.data.jobId);

  // Exact replay of same eventId -> 200 duplicate:true (no duplicate async job)
  const dup = await site.ask('POST', '/api/v1/providers/webhooks/mock', {
    headers: {
      'content-type': 'application/json',
      'x-webhook-timestamp': String(nowSec),
      'x-webhook-signature': validSig
    },
    raw: payload
  });
  assert.equal(dup.status, 200, dup.text);
  assert.equal(dup.json.data.duplicate, true);
  assert.equal(dup.json.data.jobId, first.json.data.jobId);

  // Admin dashboard reflects all 7 RBAC roles, queued webhook, and queued async job
  const adminRes = await site.ask('GET', '/api/v1/admin', { as: admin });
  assert.equal(adminRes.status, 200, adminRes.text);
  const roles = adminRes.json.data.rbacMatrix.map((entry) => entry.role);
  for (const r of ['SUPER_ADMIN', 'ADMIN', 'TECHNICAL_ADMIN', 'FINANCE_ADMIN', 'CUSTOMER_SUPPORT', 'TELECOM_OPERATOR', 'CUSTOMER']) {
    assert.ok(roles.includes(r), `RBAC matrix missing role ${r}`);
  }
  assert.ok((adminRes.json.data.webhooks.byStatus.queued ?? 0) >= 1, 'Expected queued webhook event in admin summary');
  assert.ok((adminRes.json.data.asyncQueue.counts.pending ?? 0) >= 1, 'Expected pending async job in admin summary');
});

test('concurrent load smoke test (50 parallel requests) passes with zero 5xx and Prometheus metrics reflect traffic', async () => {
  const start = performance.now();
  const requests = Array.from({ length: 50 }, (_, i) =>
    site.ask('GET', i % 2 === 0 ? '/api/v1/packages' : '/api/v1/health')
  );
  const results = await Promise.all(requests);
  const elapsedMs = performance.now() - start;

  for (const r of results) {
    assert.equal(r.status, 200, `Unexpected status under load: ${r.status} ${r.text}`);
    assert.equal(r.json.ok, true);
  }
  assert.ok(elapsedMs < 10_000, `50 parallel requests took too long: ${elapsedMs.toFixed(1)}ms`);

  const metrics = await site.ask('GET', '/api/v1/metrics', {
    headers: { authorization: `Bearer ${SCRAPE_TOKEN}` }
  });
  assert.equal(metrics.status, 200, metrics.text);
  assert.match(metrics.text, /telebey_http_requests_total/);
  assert.match(metrics.text, /telebey_webhook_failures_total [1-9]/);
});
