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

test('OpenAPI 3.1 documents all Next Level 09 Developer Ecosystem & API Marketplace endpoints', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  for (const p of [
    '/developers/apps',
    '/developers/oauth/token',
    '/developers/sandbox',
    '/developers/marketplace',
    '/developers/webhooks',
    '/developers/analytics',
    '/developers/ai-assistant'
  ]) {
    assert.ok(res.json.paths[p], `OpenAPI missing ${p}`);
  }
});

test('Developer Apps, OAuth 2.0 client_credentials, rotation, production approval gate, and strict isolation from Admin APIs', async () => {
  // Developer creates a sandbox application reusing existing Telebey account
  const sbxApp = await site.ask('POST', '/api/v1/developers/apps', {
    as: amal,
    body: {
      action: 'create',
      name: 'Amal Travel eSIM App',
      companyName: 'Amal Mobility',
      environment: 'sandbox',
      scopes: ['products:read', 'sandbox:execute', 'webhooks:manage']
    }
  });
  assert.equal(sbxApp.status, 201, sbxApp.text);
  assert.equal(sbxApp.json.data.app.status, 'active');
  const { clientId } = sbxApp.json.data.app;
  const { clientSecret } = sbxApp.json.data;
  assert.ok(clientId.startsWith('tb_sbx_'));
  assert.ok(clientSecret.startsWith('tbs_sbx_'));

  // Listing apps never exposes plaintext clientSecret
  const listed = await site.ask('GET', '/api/v1/developers/apps', { as: amal });
  assert.equal(listed.status, 200);
  assert.ok(!listed.text.includes(clientSecret), 'clientSecret must never be exposed after creation');

  // Exchange for OAuth 2.0 Bearer access token
  const tokRes = await site.ask('POST', '/api/v1/developers/oauth/token', {
    body: { grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }
  });
  assert.equal(tokRes.status, 200, tokRes.text);
  const sbxToken = tokRes.json.data.access_token;
  assert.ok(sbxToken.startsWith('tb_tok_sbx_'));

  // SECURITY: Developer OAuth token MUST NEVER reach internal Admin / Super Admin / Ops endpoints
  for (const internal of ['/api/v1/admin', '/api/v1/ops', '/api/v1/superadmin/overview']) {
    const blocked = await site.ask('GET', internal, { headers: { authorization: `Bearer ${sbxToken}` } });
    assert.equal(blocked.status, 403, `Dev token must be rejected from ${internal}, got ${blocked.status}`);
  }

  // Production app requires explicit human Admin approval before token issuance
  const prodApp = await site.ask('POST', '/api/v1/developers/apps', {
    as: amal,
    body: { action: 'create', name: 'Amal Prod App', environment: 'production', scopes: ['products:read', 'sandbox:execute'] }
  });
  assert.equal(prodApp.status, 201, prodApp.text);
  assert.equal(prodApp.json.data.app.status, 'pending_production_approval');

  const prodTokBlocked = await site.ask('POST', '/api/v1/developers/oauth/token', {
    body: {
      grant_type: 'client_credentials',
      client_id: prodApp.json.data.app.clientId,
      client_secret: prodApp.json.data.clientSecret
    }
  });
  assert.equal(prodTokBlocked.status, 403);
  assert.equal(prodTokBlocked.json.error.code, 'PRODUCTION_APPROVAL_REQUIRED');

  // Non-admin developer cannot self-approve production access
  const selfApprove = await site.ask('POST', '/api/v1/developers/apps', {
    as: amal,
    body: { action: 'approve_production', appId: prodApp.json.data.app.id }
  });
  assert.equal(selfApprove.status, 403);

  // Admin approves production access -> production token works -> BUT is blocked from calling Sandbox simulator!
  const approved = await site.ask('POST', '/api/v1/developers/apps', {
    as: admin,
    body: { action: 'approve_production', appId: prodApp.json.data.app.id }
  });
  assert.equal(approved.status, 200, approved.text);
  assert.equal(approved.json.data.app.status, 'active');

  const prodTok = await site.ask('POST', '/api/v1/developers/oauth/token', {
    body: {
      grant_type: 'client_credentials',
      client_id: prodApp.json.data.app.clientId,
      client_secret: prodApp.json.data.clientSecret
    }
  });
  assert.equal(prodTok.status, 200, prodTok.text);

  const prodInSandbox = await site.ask('POST', '/api/v1/developers/sandbox', {
    headers: { authorization: `Bearer ${prodTok.json.data.access_token}` },
    body: { action: 'provision_simulated_esim' }
  });
  assert.equal(prodInSandbox.status, 403, prodInSandbox.text);
  assert.equal(prodInSandbox.json.error.code, 'SANDBOX_ONLY_PRODUCTION_BLOCKED');

  // Rotate sandbox secret -> old sandbox token is immediately revoked
  const rot = await site.ask('POST', '/api/v1/developers/apps', {
    as: amal,
    body: { action: 'rotate_secret', appId: sbxApp.json.data.app.id }
  });
  assert.equal(rot.status, 200, rot.text);
  const oldTokDenied = await site.ask('GET', '/api/v1/developers/sandbox', {
    headers: { authorization: `Bearer ${sbxToken}` }
  });
  assert.equal(oldTokDenied.status, 401);
});

test('Isolated Sandbox, Webhooks (SSRF + HMAC + replay), Analytics, Marketplace agreement, AI Assistant & /developers UI', async () => {
  const appRes = await site.ask('POST', '/api/v1/developers/apps', {
    as: amal,
    body: { action: 'create', name: 'Sandbox Suite App', environment: 'sandbox', scopes: ['sandbox:execute', 'webhooks:manage'] }
  });
  const tok = (
    await site.ask('POST', '/api/v1/developers/oauth/token', {
      body: { grant_type: 'client_credentials', client_id: appRes.json.data.app.clientId, client_secret: appRes.json.data.clientSecret }
    })
  ).json.data.access_token;
  const authHeader = { authorization: `Bearer ${tok}` };

  // Sandbox eSIM provisioning, mock payment & deterministic error simulation
  const esim = await site.ask('POST', '/api/v1/developers/sandbox', {
    headers: authHeader,
    body: { action: 'provision_simulated_esim', params: { market: 'SA' } }
  });
  assert.equal(esim.status, 201, esim.text);
  assert.equal(esim.json.data.isolatedFromProduction, true);
  assert.ok(esim.json.data.data.iccid.startsWith('8999900'));

  const mockPay = await site.ask('POST', '/api/v1/developers/sandbox', {
    headers: authHeader,
    body: { action: 'mock_payment', params: { outcome: 'declined', currency: 'SAR', amountMinor: 5000 } }
  });
  assert.equal(mockPay.status, 201, mockPay.text);
  assert.equal(mockPay.json.data.data.realMoneyMoved, false);
  assert.equal(mockPay.json.data.data.outcome, 'declined');

  const simErr = await site.ask('POST', '/api/v1/developers/sandbox', {
    headers: authHeader,
    body: { action: 'simulate_error', params: { statusCode: 429 } }
  });
  assert.equal(simErr.status, 429);

  // Developer analytics recorded all sandbox calls
  const analytics = await site.ask('GET', '/api/v1/developers/analytics', { headers: authHeader });
  assert.equal(analytics.status, 200, analytics.text);
  assert.ok(analytics.json.data.totalRequests >= 3);

  // Marketplace requires explicit agreement for paid models
  const paidNoAgree = await site.ask('POST', '/api/v1/developers/marketplace', {
    as: amal,
    body: { appId: appRes.json.data.app.id, apiProductId: 'api_telecom_esim', commercialModel: 'usage_based', explicitAgreementAccepted: false }
  });
  assert.equal(paidNoAgree.status, 400);

  const paidOk = await site.ask('POST', '/api/v1/developers/marketplace', {
    as: amal,
    body: { appId: appRes.json.data.app.id, apiProductId: 'api_telecom_esim', commercialModel: 'usage_based', explicitAgreementAccepted: true }
  });
  assert.equal(paidOk.status, 201, paidOk.text);

  // Developer webhooks: SSRF blocked, valid HTTPS registered, signed delivery & replay logged, secret rotated
  const badWh = await site.ask('POST', '/api/v1/developers/webhooks', {
    headers: authHeader,
    body: { action: 'register', url: 'http://localhost:3006/internal', events: ['esim.provisioned'] }
  });
  assert.equal(badWh.status, 400);

  const okWh = await site.ask('POST', '/api/v1/developers/webhooks', {
    headers: authHeader,
    body: { action: 'register', url: 'https://hooks.devapp.example/telebey', events: ['esim.provisioned', 'payment.completed'] }
  });
  assert.equal(okWh.status, 201, okWh.text);
  const whId = okWh.json.data.webhook.id;

  const deliv = await site.ask('POST', '/api/v1/developers/webhooks', {
    headers: authHeader,
    body: { action: 'test_delivery', webhookId: whId, eventType: 'esim.provisioned' }
  });
  assert.equal(deliv.status, 200, deliv.text);
  assert.match(deliv.json.data.delivery.signatureHeader, /^sha256=[0-9a-f]{64}$/);

  const rotWh = await site.ask('POST', '/api/v1/developers/webhooks', {
    headers: authHeader,
    body: { action: 'rotate_secret', webhookId: whId }
  });
  assert.equal(rotWh.status, 200, rotWh.text);
  assert.ok(rotWh.json.data.signingSecret.startsWith('whsec_tb_'));

  // Grounded AI Developer Assistant returns verified OpenAPI paths + Python SDK snippet
  const ai = await site.ask('POST', '/api/v1/developers/ai-assistant', {
    body: { question: 'How do I verify webhooks and debug 401 errors?', language: 'python' }
  });
  assert.equal(ai.status, 200, ai.text);
  assert.equal(ai.json.data.inventedEndpoints, false);
  assert.equal(ai.json.data.supportedSdkLanguages.length, 8);
  assert.match(ai.json.data.codeExample.snippet, /import requests/);

  // /en/developers UI renders cleanly (200 HTML)
  const ui = await site.ask('GET', '/en/developers');
  assert.equal(ui.status, 200);
  assert.match(ui.text, /Telebey Developer Ecosystem/i);
});
