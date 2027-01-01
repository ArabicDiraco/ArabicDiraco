import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { createAdminServer, createSocialServer } from '../src/server.mjs';
import { closeDb, getVerifiedStats } from '../src/lib/db.mjs';
import { resetRateLimits } from '../src/lib/spam.mjs';
import { adminHeaders, openDoors, ownFolder, SECRETS, signed } from './kit.mjs';

/** Who gets in, and who doesn't. */

const folder = ownFolder({ ADDRESS_HEADER: 'x-forwarded-for' });
let doors;
let last = 0;
/** Everybody in these tests has an address of their own, so one test doesn't shut the next one out. */
const somebody = () => ({ 'x-forwarded-for': `1.2.3.4, 203.0.113.${++last}` });

before(async () => { doors = await openDoors({ createSocialServer, createAdminServer }); });
beforeEach(resetRateLimits);
after(() => { doors.close(); closeDb(); folder.remove(); delete process.env.ADDRESS_HEADER; });

const total = () => getVerifiedStats().totalMessages;
const tiktok = (id) => ({ id, sender_id: 'u1', sender_handle: 'ali', text: 'How does it work?' });

test('the public door shows nothing of Admin, whatever somebody tries', async () => {
  for (const path of ['/api/admin/overview', '/api/admin/overview/', '//api/admin/overview', '/%61pi/admin/overview', '/webhooks/../api/admin/overview', '/api/admin/drain', '/', '/webhooks', '/webhooks/youtube', '/webhooks/__proto__', '/webhooks/constructor']) {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
      const res = await fetch(doors.base + path, { method, headers: { ...somebody(), ...adminHeaders(method, path) } });
      assert.equal(res.status, 404, `${method} ${path}`);
      assert.ok(!/stats|approvals|messages/.test(await res.text()));
    }
  }
});

test('Admin’s door only answers what Admin signed, once, and only for a minute', async () => {
  const path = '/api/admin/overview';
  const ask = async (headers, how = {}) => (await fetch(doors.adminBase + (how.path || path), { method: how.method || 'GET', headers: { ...somebody(), ...headers }, ...(how.body ? { body: how.body } : {}) })).status;
  assert.equal(await ask({}), 401, 'nothing');
  assert.equal(await ask({ authorization: `Bearer ${SECRETS.ADMIN_API_TOKEN}` }), 401, 'the secret itself');
  assert.equal(await ask(adminHeaders('GET', path, '', { secret: 'x'.repeat(40) })), 401, 'another secret');
  assert.equal(await ask(adminHeaders('GET', path, '', { time: Date.now() - 61_000 })), 401, 'too old');
  assert.equal(await ask(adminHeaders('GET', path, '', { time: Date.now() + 61_000 })), 401, 'from the future');
  assert.equal(await ask({ ...adminHeaders('GET', path), 'x-telebey-who': 'Somebody%20else' }), 401, 'another name');
  assert.equal(await ask(adminHeaders('GET', path), { path: `${path}?a=1` }), 401, 'another address');
  assert.equal(await ask(adminHeaders('POST', '/api/admin/drain'), { method: 'POST', path: '/api/admin/drain', body: '{}' }), 401, 'something was put in');
  const once = adminHeaders('GET', path);
  assert.equal(await ask(once), 200);
  assert.equal(await ask(once), 401, 'the same one again');
});

test('with a short secret Admin’s door stays closed', async () => {
  process.env.ADMIN_API_TOKEN = 'short';
  const res = await fetch(`${doors.adminBase}/api/admin/overview`, { headers: { ...somebody(), ...adminHeaders('GET', '/api/admin/overview', '', { secret: 'short' }) } });
  process.env.ADMIN_API_TOKEN = SECRETS.ADMIN_API_TOKEN;
  assert.equal(res.status, 401);
});

test('a wrong signature gets nobody in, and an old one can’t be used again', async () => {
  const before_ = total();
  const old = Math.floor(Date.now() / 1000) - 400;
  const wrong = [
    ['/webhooks/meta', () => ({ 'x-hub-signature-256': `sha256=${'0'.repeat(64)}` })],
    ['/webhooks/meta', (raw) => signed.meta(`${raw} `)],
    ['/webhooks/whatsapp', (raw) => signed.meta(raw, SECRETS.THREADS_APP_SECRET)],
    ['/webhooks/telegram', () => ({ 'x-telegram-bot-api-secret-token': 'test_tg_secreT' })],
    ['/webhooks/x', (raw) => ({ 'x-twitter-webhooks-signature': signed.meta(raw, SECRETS.X_API_CONSUMER_SECRET)['x-hub-signature-256'] })],
    ['/webhooks/linkedin', (raw) => ({ 'x-li-signature': signed.meta(raw, SECRETS.LINKEDIN_CLIENT_SECRET)['x-hub-signature-256'] })],
    ['/webhooks/discord', (raw) => signed.discord(raw, old)],
    ['/webhooks/tiktok', (raw) => signed.tiktok(raw, old)],
    ['/webhooks/reddit', (raw) => signed.reddit(raw, old)],
    ['/webhooks/tiktok', (raw) => ({ 'tiktok-signature': signed.tiktok(raw)['tiktok-signature'].replace(/^t=\d+,/, '') })]
  ];
  for (const [path, sign] of wrong) assert.equal((await doors.post(path, tiktok('w1'), sign, somebody())).status, 401, path);
  assert.equal((await doors.slack({ type: 'block_actions', actions: [] }, (raw) => signed.slack(raw, old))).status, 401, 'slack');
  assert.equal(total(), before_);
  assert.equal((await doors.post('/webhooks/tiktok', tiktok('right1'), signed.tiktok, somebody())).status, 200);
  assert.equal(total(), before_ + 1);
});

test('without a secret in the settings a door stays closed for everybody', async () => {
  for (const [name, path, sign] of [['META_APP_SECRET', '/webhooks/whatsapp', (raw) => signed.meta(raw, '')], ['TELEGRAM_WEBHOOK_SECRET', '/webhooks/telegram', () => ({ 'x-telegram-bot-api-secret-token': '' })], ['REDDIT_WEBHOOK_SECRET', '/webhooks/reddit', signed.reddit], ['LINKEDIN_CLIENT_SECRET', '/webhooks/linkedin', signed.linkedin]]) {
    process.env[name] = '';
    assert.equal((await doors.post(path, tiktok('n1'), sign, somebody())).status, 401, name);
    process.env[name] = SECRETS[name];
  }
});

test('handshakes: only the right question gets an answer, and never as a page', async () => {
  const wrong = await doors.get('/webhooks/meta?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1', somebody());
  assert.equal(wrong.status, 403);
  const page = await doors.get(`/webhooks/meta?hub.mode=subscribe&hub.verify_token=${SECRETS.META_VERIFY_TOKEN}&hub.challenge=${encodeURIComponent('<script>alert(1)</script>')}`, somebody());
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /^text\/plain/);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await doors.get(`/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${SECRETS.META_VERIFY_TOKEN}&hub.challenge=9`, somebody())).text, '9');

  const li = await doors.get('/webhooks/linkedin?challengeCode=890e4665-4dfe-4ab1-b689-ed553bceeed0', somebody());
  assert.deepEqual(li.json, { challengeCode: '890e4665-4dfe-4ab1-b689-ed553bceeed0', challengeResponse: (await import('node:crypto')).createHmac('sha256', SECRETS.LINKEDIN_CLIENT_SECRET).update('890e4665-4dfe-4ab1-b689-ed553bceeed0').digest('hex') });
  assert.equal((await doors.get('/webhooks/linkedin', somebody())).status, 403);
  assert.equal((await doors.get('/webhooks/x', somebody())).status, 403);
  assert.equal((await doors.get('/webhooks/telegram', somebody())).status, 405);
});

test('thirty wrong signatures and that address is out, but only that one', async () => {
  const lines = [];
  const log = console.log;
  console.log = (line) => lines.push(String(line));
  const him = { 'x-forwarded-for': '198.51.100.7' };
  for (let i = 0; i < 30; i++) assert.equal((await doors.post('/webhooks/meta', {}, () => ({ 'x-hub-signature-256': 'sha256=0' }), him)).status, 401);
  assert.equal((await doors.post('/webhooks/tiktok', tiktok('out1'), signed.tiktok, him)).status, 429);
  // Only the last address counts: that is the one the proxy in front adds itself.
  assert.equal((await doors.post('/webhooks/tiktok', tiktok('out2'), signed.tiktok, { 'x-forwarded-for': '198.51.100.7, 203.0.113.250' })).status, 200);
  assert.equal((await doors.get('/health', him)).status, 200);
  console.log = log;
  const said = lines.filter((l) => l.includes('wrong-signature')).map((l) => JSON.parse(l));
  assert.equal(said.length, 30);
  assert.deepEqual([said[0].log, said[0].path, said[0].address], ['telebey-social', '/webhooks/meta', '198.51.100.7']);
});

test('too big, broken and strange questions don’t get far', async () => {
  assert.equal((await doors.post('/webhooks/tiktok', 'x'.repeat(1_100_000), signed.tiktok, somebody())).status, 413);
  for (const raw of ['', '[', '"text"', '5', 'null']) assert.equal((await doors.post('/webhooks/tiktok', raw, signed.tiktok, somebody())).status, 400, raw);
  for (const [path, sign] of [['/webhooks/meta', signed.meta], ['/webhooks/whatsapp', signed.meta], ['/webhooks/telegram', signed.telegram], ['/webhooks/discord', signed.discord], ['/webhooks/x', signed.x], ['/webhooks/linkedin', signed.linkedin], ['/webhooks/tiktok', signed.tiktok]]) {
    for (const body of [{}, [], { entry: 5, events: 'x', message: null, notifications: {} }, { entry: [null, { changes: [null, { value: null }], messaging: [null, {}] }], values: { value: null }, direct_message_events: [null], tweet_create_events: [null], notifications: [null] }]) {
      assert.equal((await doors.post(path, body, sign, somebody())).status, 200, `${path} ${JSON.stringify(body)}`);
    }
  }
  // Says it is small and then keeps sending.
  const { port } = new URL(doors.base);
  const status = await new Promise((done, stop) => {
    const req = http.request({ port, host: '127.0.0.1', path: '/webhooks/tiktok', method: 'POST', headers: { ...somebody(), 'tiktok-signature': 't=1,s=1', 'transfer-encoding': 'chunked' } }, (res) => done(res.statusCode));
    req.on('error', stop);
    for (let i = 0; i < 20; i++) req.write('x'.repeat(100_000));
    req.end();
  });
  assert.equal(status, 413);
});
