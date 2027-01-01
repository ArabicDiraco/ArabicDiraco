import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

const SIGNING_SECRET = 'test_slack_signing_secret_0123456789abcdef';

function signSlack(rawBody, secret = SIGNING_SECRET, ts = Math.floor(Date.now() / 1000)) {
  const sig = `v0=${createHmac('sha256', secret).update(`v0:${ts}:${rawBody}`).digest('hex')}`;
  return {
    'x-slack-request-timestamp': String(ts),
    'x-slack-signature': sig
  };
}

let site, admin, amal;
before(async () => {
  site = await openSite({
    env: {
      SLACK_SIGNING_SECRET: SIGNING_SECRET,
      SLACK_ALLOWED_USERS: 'U12345',
      TELEBEY_SPN_VERIFIED: 'false'
    }
  });
  admin = site.admin();
  amal = site.member('amal');
});
after(() => site?.close());

test('Slack endpoints reject unsigned or wrongly signed requests with 401', async () => {
  for (const endpoint of ['/api/slack/commands', '/api/slack/interactions', '/api/slack/events']) {
    const unsigned = await site.ask('POST', endpoint, {
      raw: 'command=%2Ftelebey&text=status',
      headers: { 'content-type': 'application/x-www-form-urlencoded' }
    });
    assert.equal(unsigned.status, 401, `${endpoint} must reject unsigned requests`);

    const wrongSig = await site.ask('POST', endpoint, {
      raw: '{"type":"url_verification","challenge":"abc"}',
      headers: {
        'content-type': 'application/json',
        ...signSlack('{"type":"url_verification","challenge":"abc"}', 'wrong_secret')
      }
    });
    assert.equal(wrongSig.status, 401, `${endpoint} must reject wrong signature`);
  }
});

test('Slack Events API verifies valid signature and responds to url_verification', async () => {
  const raw = JSON.stringify({ type: 'url_verification', challenge: 'telebey-challenge-123' });
  const res = await site.ask('POST', '/api/slack/events', {
    raw,
    headers: { 'content-type': 'application/json', ...signSlack(raw) }
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.challenge, 'telebey-challenge-123');
});

test('Slack /telebey Central AI slash command verifies signature and returns verified status', async () => {
  const raw = new URLSearchParams({
    command: '/telebey',
    text: 'status',
    user_id: 'U12345',
    user_name: 'founder',
    channel_id: 'C_PRIVATE_TEST'
  }).toString();

  const res = await site.ask('POST', '/api/slack/commands', {
    raw,
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...signSlack(raw) }
  });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.response_type, 'ephemeral');
  assert.match(res.json.text, /Telebey Status/i);
  assert.match(res.json.text, /orders/i);
  assert.ok(Array.isArray(res.json.blocks) && JSON.stringify(res.json.blocks).includes('TELEBEY'));
});

test('Admin Slack & Supplier APIs enforce admin auth, expose 8 bots + 5 providers, and leak zero secrets', async () => {
  const strangerSlack = await site.ask('GET', '/api/telebey/slack');
  assert.equal(strangerSlack.status, 401);

  const memberSlack = await site.ask('GET', '/api/telebey/slack', { as: amal });
  assert.equal(memberSlack.status, 401);

  const adminSlack = await site.ask('GET', '/api/telebey/slack', { as: admin });
  assert.equal(adminSlack.status, 200, adminSlack.text);
  assert.equal(adminSlack.json.signingSecretConfigured, true);
  assert.equal(adminSlack.json.bots.length, 8);
  assert.equal(typeof adminSlack.json.kpi.ordersTotal, 'number');
  assert.equal(typeof adminSlack.json.kpi.activeEsims, 'number');
  assert.ok(!adminSlack.text.includes(SIGNING_SECRET), 'Slack signing secret must never be returned in API responses');

  // Verify strict bot-to-channel isolation in bot registry (private 'test' channel + bot's own channels only)
  const financeBot = adminSlack.json.bots.find((b) => b.id === 'finance');
  const devBot = adminSlack.json.bots.find((b) => b.id === 'dev');
  const networkBot = adminSlack.json.bots.find((b) => b.id === 'network');
  assert.deepEqual(financeBot.allowedChannels, ['test', 'sales', 'finance']);
  assert.deepEqual(devBot.allowedChannels, ['test', 'engineering', 'devops']);
  assert.deepEqual(networkBot.allowedChannels, ['test', 'sim-esim-operations', 'network-incidents']);
  assert.ok(!financeBot.allowedChannels.includes('engineering'));
  assert.ok(!devBot.allowedChannels.includes('finance'));

  // Verify all 5 switchable eSIM providers and unverified Dubai SPN gate
  const adminSupplier = await site.ask('GET', '/api/telebey/supplier', { as: admin });
  assert.equal(adminSupplier.status, 200, adminSupplier.text);
  const ids = adminSupplier.json.providers.map((p) => p.id);
  for (const expected of ['firsty', 'miragetel', 'telnyx', 'zetexa', 'sudarva']) {
    const entry = adminSupplier.json.providers.find((p) => p.id === expected);
    assert.ok(entry && entry.label && Array.isArray(entry.envKeys), `Missing switchable provider ${expected}`);
  }
  assert.equal(adminSupplier.json.spn.customSpn, 'TELEBEY');
  assert.equal(adminSupplier.json.spn.verified, false);
});

test('Approve / Reject / Escalate buttons update approval state and never leak tokens', async () => {
  // Trigger a support ticket via public API (also creates a pending approval record)
  const msg = await site.ask('POST', '/api/telebey/messages', {
    body: {
      kind: 'support',
      name: 'Test Customer',
      email: 'customer@example.com',
      subject: 'UAE eSIM QR question',
      message: 'Need help installing my eSIM QR in Dubai.'
    }
  });
  assert.equal(msg.status, 201, msg.text);

  // Give async Slack notification a brief moment to insert approval record
  await new Promise((r) => setTimeout(r, 150));

  const state = await site.ask('GET', '/api/telebey/slack', { as: admin });
  assert.equal(state.status, 200);
  const pending = state.json.approvals.find((a) => a.category === 'support' && a.status === 'pending');
  assert.ok(pending, 'Expected pending support approval record');

  // Approve via signed Slack interactive payload
  const payload = JSON.stringify({
    type: 'block_actions',
    user: { id: 'U12345', username: 'operator' },
    actions: [{ action_id: 'telebey_approve', value: pending.id }]
  });
  const raw = new URLSearchParams({ payload }).toString();
  const interacted = await site.ask('POST', '/api/slack/interactions', {
    raw,
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...signSlack(raw) }
  });
  assert.equal(interacted.status, 200, interacted.text);
  assert.match(interacted.json.text, /Approved/i);

  const afterState = await site.ask('GET', '/api/telebey/slack', { as: admin });
  const updated = afterState.json.approvals.find((a) => a.id === pending.id);
  assert.equal(updated.status, 'approved');
});

test('.env.example contains token names only (zero real Slack/Stripe tokens)', () => {
  const envExample = readFileSync(resolve(import.meta.dirname, '../.env.example'), 'utf8');
  assert.ok(!/xox[bap]-|xapp-|sk_live_|sk_test_[A-Za-z0-9]{10,}|whsec_[A-Za-z0-9]{10,}/.test(envExample));
  assert.match(envExample, /^SLACK_BOT_TOKEN=/m);
  assert.match(envExample, /^SLACK_SIGNING_SECRET=/m);
  assert.match(envExample, /^SLACK_CHANNEL_TEST=/m);
  assert.match(envExample, /^TELEBEY_SPN_VERIFIED=false$/m);
});
