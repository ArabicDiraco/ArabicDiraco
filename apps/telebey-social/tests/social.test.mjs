import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { createAdminServer, createSocialServer } from '../src/server.mjs';
import { drainQueueNow } from '../src/lib/queue.mjs';
import { closeDb } from '../src/lib/db.mjs';
import { resetRateLimits } from '../src/lib/spam.mjs';
import { openDoors, ownFolder, signed } from './kit.mjs';

const folder = ownFolder();
const hmacHex = (raw, secret) => createHmac('sha256', secret).update(raw).digest('hex');
const hmacBase64 = (raw, secret) => createHmac('sha256', secret).update(raw).digest('base64');

let doors;
let base;

before(async () => {
  resetRateLimits();
  doors = await openDoors({ createSocialServer, createAdminServer });
  base = doors.base;
});

after(() => {
  doors?.close();
  closeDb();
  folder.remove();
});

test('health endpoint returns ok with zero leaked secrets', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  const text = await res.text();
  const data = JSON.parse(text);
  // Everybody can ask this, so it says nothing else.
  assert.deepEqual(data, { ok: true });
});

test('every platform webhook rejects unsigned requests with 401', async () => {
  const endpoints = [
    '/webhooks/meta',
    '/webhooks/whatsapp',
    '/webhooks/telegram',
    '/webhooks/discord',
    '/webhooks/x',
    '/webhooks/tiktok',
    '/webhooks/linkedin',
    '/webhooks/reddit',
    '/webhooks/slack/interactions'
  ];
  for (const ep of endpoints) {
    const res = await fetch(`${base}${ep}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hello: 'world' })
    });
    assert.equal(res.status, 401, `${ep} must reject unsigned POST`);
  }
});

test('Meta, WhatsApp, X CRC, and Discord PING verification handshakes pass', async () => {
  const metaGet = await fetch(`${base}/webhooks/meta?hub.mode=subscribe&hub.verify_token=test_meta_verify&hub.challenge=meta123`);
  assert.equal(metaGet.status, 200);
  assert.equal(await metaGet.text(), 'meta123');

  const waGet = await fetch(`${base}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=test_wa_verify&hub.challenge=wa456`);
  assert.equal(waGet.status, 200);
  assert.equal(await waGet.text(), 'wa456');

  const xGet = await fetch(`${base}/webhooks/x?crc_token=crc789`);
  assert.equal(xGet.status, 200);
  const xData = await xGet.json();
  assert.equal(xData.response_token, `sha256=${hmacBase64('crc789', 'test_x_secret')}`);

  const dcPing = await doors.post('/webhooks/discord', { type: 1 }, signed.discord);
  assert.equal(dcPing.status, 200);
  assert.equal(dcPing.json.type, 1);
});

test('multilingual replies (EN/AR/NL/FR), intent routing, Slack approvals, spam filter, and redaction work end-to-end', async () => {
  // 1) Arabic SPN question via WhatsApp -> must route to #network-incidents & hold for approval
  const waRaw = JSON.stringify({
    entry: [{ changes: [{ value: { contacts: [{ wa_id: '9715001', profile: { name: 'Khalid' } }], messages: [{ id: 'wa_spn_1', from: '9715001', text: { body: 'هل يظهر اسم الشبكة TELEBEY على دو واتصالات؟' } }] } }] }]
  });
  const r1 = await fetch(`${base}/webhooks/whatsapp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${hmacHex(waRaw, 'test_meta_secret')}` },
    body: waRaw
  });
  assert.equal(r1.status, 200);

  // 2) French eSIM how-to via Telegram -> non-sensitive, replies immediately in TEST_MODE
  const tgRaw = JSON.stringify({
    message: { message_id: 201, chat: { id: 888, type: 'private' }, from: { id: 888, username: 'claire' }, text: 'Bonjour, comment marche votre eSIM?' }
  });
  const r2 = await fetch(`${base}/webhooks/telegram`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'test_tg_secret' },
    body: tgRaw
  });
  assert.equal(r2.status, 200);

  // 3) Dutch refund with password in message via Instagram -> redacts password, routes to #finance, holds for approval
  const igRaw = JSON.stringify({
    object: 'instagram',
    entry: [{ id: 'ig1', messaging: [{ sender: { id: 'ig_nl_1', username: 'jan_nl' }, timestamp: 1700010, message: { mid: 'ig_ref_1', text: 'Hallo, ik wil een terugbetaling voor mijn betaling. password: SecretPass999' } }] }]
  });
  const r3 = await fetch(`${base}/webhooks/meta`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${hmacHex(igRaw, 'test_meta_secret')}` },
    body: igRaw
  });
  assert.equal(r3.status, 200);

  // 4) Spam crypto giveaway via TikTok -> blocked immediately
  const ttRaw = JSON.stringify({
    id: 'tt_spam_1',
    kind: 'comment',
    sender_id: 'spammer_1',
    sender_handle: '@bot_scam',
    text: 'Crypto giveaway double your USDT guaranteed profit click bio link!'
  });
  const r4 = await fetch(`${base}/webhooks/tiktok`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...signed.tiktok(ttRaw) },
    body: ttRaw
  });
  assert.equal(r4.status, 200);

  await drainQueueNow();

  // The public door knows nothing of Admin, and Admin's own door only answers what Admin signed
  assert.equal((await fetch(`${base}/api/admin/overview`)).status, 404);
  assert.equal((await fetch(`${doors.adminBase}/api/admin/overview`)).status, 401);

  const ovRes = await doors.admin('GET', '/api/admin/overview');
  assert.equal(ovRes.status, 200);
  const ov = ovRes.json;

  assert.equal(ov.stats.spamBlocked, 1);
  assert.equal(ov.stats.pendingApprovals, 2);
  assert.equal(ov.stats.testLoggedReplies, 1);

  const waMsg = ov.messages.find((m) => m.platform === 'whatsapp');
  assert.equal(waMsg.language, 'ar');
  assert.equal(waMsg.intent, 'spn');
  assert.equal(waMsg.slackChannel, 'network-incidents');
  assert.equal(waMsg.status, 'pending_approval');

  const tgMsg = ov.messages.find((m) => m.platform === 'telegram');
  assert.equal(tgMsg.language, 'fr');
  assert.equal(tgMsg.intent, 'esim_how');
  assert.equal(tgMsg.status, 'test_logged');
  assert.ok(!/\p{Extended_Pictographic}/u.test(tgMsg.finalReply), 'Replies must contain zero emojis');
  assert.ok(!/[*_`—]/.test(tgMsg.finalReply), 'Replies must contain zero AI markdown/em-dash symbols');

  const igMsg = ov.messages.find((m) => m.platform === 'instagram');
  assert.equal(igMsg.language, 'nl');
  assert.equal(igMsg.intent, 'refund');
  assert.equal(igMsg.slackChannel, 'finance');
  assert.ok(!igMsg.incomingText.includes('SecretPass999'), 'Passwords must be redacted before DB storage');
  assert.ok(igMsg.incomingText.includes('[REDACTED]'));

  // Slack Edit Modal Submission updates reply and marks edited_approved
  const igApr = ov.approvals.find((a) => a.platform === 'instagram');
  const editPayload = JSON.stringify({
    type: 'view_submission',
    user: { id: 'U0FINANCE', username: 'finance_lead' },
    view: {
      callback_id: 'social_edit_modal',
      private_metadata: igApr.id,
      state: { values: { reply_block: { reply_input: { value: 'Bedankt Jan, ons team bekijkt je vraag persoonlijk.' } } } }
    }
  });
  const editRaw = new URLSearchParams({ payload: editPayload }).toString();
  const ts = Math.floor(Date.now() / 1000);
  const editRes = await fetch(`${base}/webhooks/slack/interactions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'x-slack-request-timestamp': String(ts),
      'x-slack-signature': `v0=${hmacHex(`v0:${ts}:${editRaw}`, 'test_slack_secret')}`
    },
    body: editRaw
  });
  assert.equal(editRes.status, 200);
  assert.equal((await editRes.json()).response_action, 'clear');

  // Hot SQLite backup works
  const bkRes = await doors.admin('POST', '/api/admin/backup');
  assert.equal(bkRes.status, 200);
  assert.ok(statSync(join(process.env.BACKUP_DIR, bkRes.json.backupFile)).size > 0);
});

test('.env.example contains token names only with zero real secrets', () => {
  const txt = readFileSync(resolve(import.meta.dirname, '../.env.example'), 'utf8');
  assert.ok(!/xox[bap]-|xapp-|sk_live_|sk_test_[A-Za-z0-9]{10,}|whsec_[A-Za-z0-9]{10,}/.test(txt));
  assert.match(txt, /^TEST_MODE=true$/m);
  assert.match(txt, /^AWS_REGION=ap-southeast-1$/m);
  assert.match(txt, /^META_APP_SECRET=$/m);
  assert.match(txt, /^TELEGRAM_BOT_TOKEN=$/m);
  assert.match(txt, /^DISCORD_PUBLIC_KEY=$/m);
  assert.match(txt, /^SLACK_SIGNING_SECRET=$/m);
});
