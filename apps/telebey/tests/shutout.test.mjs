// The server shuts out addresses by itself. Mostly about when it doesn't: customers and administrators must always get through.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite, until, wait } from './kit/site.mjs';

const TOOLS = ['/wp-login.php', '/.env', '/phpmyadmin/', '/.git/config', '/backup.sql', '/xmlrpc.php'];
let site;
before(async () => {
  site = await openSite({ env: { ADDRESS_HEADER: 'x-real-ip' }, speed: 1 });
});
after(() => site?.close());

const get = (path, address, more = {}) => site.ask('GET', path, { ...more, headers: { 'x-real-ip': address, 'x-geo-test': 'AE', 'user-agent': 'curl/8', ...more.headers } });
const open = async (address, more) => (await get('/en', address, more)).status;
const burgle = async (address, times = 12) => {
  for (let i = 0; i < times; i++) assert.equal((await get(TOOLS[i % TOOLS.length], address)).status, 404);
  await wait(60);
};
const state = async () => (await site.ask('GET', '/api/telebey/firewall', { as: site.admin() })).json;
const shut = async (address) => (await state()).shutOut.find((s) => s.address === address);
const hoursOf = (s) => Math.round((Date.parse(s.until) - Date.parse(s.at)) / 3_600_000);
const security = async () => (await site.ask('GET', '/api/telebey/security', { as: site.admin() })).json;

test('whoever keeps trying burglars’ tools is shut out, and nobody else', async () => {
  await burgle('203.0.113.10', 11);
  assert.equal(await open('203.0.113.10'), 200, 'eleven times can be a mistake');
  await burgle('203.0.113.10', 1);
  assert.equal(await open('203.0.113.10'), 403);
  assert.match((await get('/en', '203.0.113.10')).text, /closed it for a while/);
  assert.match((await get('/ar', '203.0.113.10')).text, /فأغلقناه لبعض الوقت/);
  assert.equal(await open('203.0.113.11'), 200);
  const s = await shut('203.0.113.10');
  assert.deepEqual([s.by, hoursOf(s)], ['firewall', 1]);
});

test('customers behind that address come in, and everybody can sign in', async () => {
  const amal = site.member('amal');
  assert.equal(await open('203.0.113.10', { as: amal }), 200);
  assert.equal((await get('/en/login', '203.0.113.10')).status, 200);
});

test('what Stripe, Slack and the supplier send still arrives', async () => {
  for (const path of ['/api/payments/stripe', '/api/slack/events', '/api/supplier/webhook']) {
    const res = await site.ask('POST', path, { body: {}, headers: { 'x-real-ip': '203.0.113.10' } });
    assert.ok([400, 401, 404].includes(res.status), `${path} answers ${res.status}: it looks at the signature, not at the address`);
  }
});

test('it stays shut after a restart, and opens by itself', async () => {
  await site.stop();
  await site.start();
  assert.equal(await open('203.0.113.10'), 403);
  await site.ahead(1.1);
  assert.equal(await open('203.0.113.10'), 200);
});

test('the second time takes a day, and after that a week', async () => {
  await burgle('203.0.113.10');
  assert.equal(hoursOf(await shut('203.0.113.10')), 24);
  await site.ahead(2);
  assert.equal(await open('203.0.113.10'), 403);
  await site.ahead(23);
  assert.equal(await open('203.0.113.10'), 200);
  await burgle('203.0.113.10');
  assert.equal(hoursOf(await shut('203.0.113.10')), 168);
});

test('an address that many customers share is never shut out for long', async () => {
  const members = ['one', 'two', 'three'].map((name) => site.member(name));
  // A moment later their sign-ins say where they are.
  await site.ahead(0.2);
  for (const m of members) assert.equal(await open('198.51.100.20', { as: m }), 200);
  for (let i = 0; i < 2; i++) {
    await burgle('198.51.100.20');
    assert.equal(hoursOf(await shut('198.51.100.20')), 1);
    await site.ahead(1.1);
  }
});

test('an address where an administrator works is left alone', async () => {
  assert.equal((await get('/api/telebey/firewall', '198.51.100.50', { as: site.admin() })).status, 200);
  await burgle('198.51.100.50', 14);
  assert.equal(await open('198.51.100.50'), 200);
  assert.equal(await shut('198.51.100.50'), undefined);
});

test('a page of somebody else can’t get a visitor shut out', async () => {
  const headers = { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'no-cors', 'sec-fetch-dest': 'image' };
  for (let i = 0; i < 14; i++) await get(TOOLS[i % TOOLS.length], '198.51.100.60', { headers });
  await wait(60);
  assert.equal(await open('198.51.100.60'), 200);
});

test('Admin shuts out and lets in, but never its own network', async () => {
  const ask = (body) => site.ask('POST', '/api/telebey/firewall', { as: site.admin(), body });
  assert.equal((await ask({ action: 'shut', address: '192.0.2.5', hours: 0, why: 'Bad' })).status, 200);
  assert.deepEqual([(await shut('192.0.2.5')).until, (await shut('192.0.2.5')).by, await open('192.0.2.5')], [null, 'admin', 403]);
  assert.equal((await ask({ action: 'open', address: '192.0.2.5' })).status, 200);
  assert.equal(await open('192.0.2.5'), 200);
  for (const address of ['10.0.0.1', '127.0.0.1', '::1', 'not an address', '']) assert.equal((await ask({ action: 'shut', address, hours: 1 })).status, 400, address);
});

test('one home has a whole block of the newer addresses, so all of those count as one', async () => {
  for (let i = 0; i < 12; i++) await get(TOOLS[i % TOOLS.length], `2001:db8:1:2::${i + 1}`);
  await wait(60);
  assert.equal(await open('2001:db8:1:2:ffff::9'), 403);
  assert.equal(await open('2001:db8:1:3::1'), 200);
});

test('when there are too many at once, the server stops and calls a person', async () => {
  const before = (await state()).shutOut.length;
  await Promise.all(Array.from({ length: 34 }, (_, i) => burgle(`203.0.113.${100 + i}`)));
  const now = (await state()).shutOut.length - before;
  assert.ok(now >= 28 && now <= 30, `${now} were shut out`);
  const incident = await until(async () => (await security()).incidents.find((i) => i.rule === 'brake'));
  assert.equal(incident.level, 'high');
});

test('when visitors can make up their address, nobody is shut out', async () => {
  const loose = await openSite();
  try {
    for (let i = 0; i < 14; i++) await loose.ask('GET', '/.env', { headers: { 'x-forwarded-for': '203.0.113.9' } });
    await wait(60);
    assert.equal((await loose.ask('GET', '/en', { headers: { 'x-forwarded-for': '203.0.113.9', 'x-geo-test': 'AE' } })).status, 200);
    const s = (await loose.ask('GET', '/api/telebey/firewall', { as: loose.admin() })).json;
    assert.deepEqual([s.sureOfAddresses, s.shutOut], [false, []]);
  } finally {
    await loose.close();
  }
});
