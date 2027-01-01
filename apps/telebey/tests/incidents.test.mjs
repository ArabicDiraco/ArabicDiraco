// Lines of the security log that belong together become an incident, the server does something about it, and somebody is woken up.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { mailbox, receiver } from './kit/alarms.mjs';
import { openSite, until, wait } from './kit/site.mjs';
import { fakeSlack } from './kit/slack.mjs';

const LINK = 'link-secret-link-secret-link-secret-12';
const HOOK = 'hook-secret';
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

let site, mail, hook, slack;
before(async () => {
  [mail, hook, slack] = await Promise.all([mailbox(), receiver(HOOK), fakeSlack()]);
  site = await openSite({
    speed: 1,
    env: {
      ADDRESS_HEADER: 'x-real-ip', ADMIN_LINK_SECRET: LINK, ADMIN_ORIGIN: 'https://admin.example.com', SMTP_URL: mail.url, MAIL_FROM: 'Telebey <site@example.com>',
      SECURITY_EMAIL: 'boss@example.com, night@example.com', SECURITY_WEBHOOK_URL: hook.url, SECURITY_WEBHOOK_SECRET: HOOK,
      SLACK_API_BASE: slack.api, SLACK_BOT_TOKEN: 'xoxb-test', SLACK_CHANNEL_INCIDENTS: 'C0INCIDENTS'
    }
  });
});
after(async () => {
  try { await site?.close(); } finally { for (const s of [mail, hook, slack]) s?.stop(); }
});

const admin = (method, path, body, more = {}) => site.fromAdmin(method, path, { as: site.admin(), body, address: '198.51.100.1', agent: MAC, ...more });
const security = async () => (await admin('GET', '/api/telebey/security')).json;
const incidents = async (rule) => (await security()).incidents.filter((i) => i.rule === rule);
const opened = (rule, n = 1) => until(async () => { const found = await incidents(rule); return found.length >= n && found; });
const read = async (id) => (await admin('GET', `/api/telebey/security/incidents/${id}`)).json;
const doing = (id, body) => admin('POST', `/api/telebey/security/incidents/${id}`, body);
const wrongPassword = (account, address) => admin('POST', '/api/telebey/admin/report', { what: 'wrong', account }, { address });
const visit = (as, agent, address = '203.0.113.200') => site.ask('GET', '/en/account', { as, headers: { 'user-agent': agent, 'x-real-ip': address, 'x-geo-test': 'AE' } });
/** Somebody uses the sign-in of a customer on another kind of device. */
async function copied(name, address) {
  const member = site.member(name);
  const db = site.db();
  db.prepare("UPDATE telebey_sessions SET kind = 'apple webkit', app = 'Safari', system = 'iPhone', address = '198.51.100.77' WHERE user_id = ? AND ended_at IS NULL").run(member.id);
  db.close();
  assert.equal((await visit(member, PHONE, '198.51.100.77')).status, 200);
  assert.equal((await visit(member, WINDOWS, address)).status, 303);
  return member;
}
const alarm = (title) => until(() => hook.calls.find((c) => c.title.includes(title)));

test('strangers, customers and editors get nothing to see', async () => {
  const amal = site.member('amal');
  const eddy = { headers: { authorization: 'Bearer editortoken' } };
  for (const path of ['/api/telebey/security', '/api/telebey/security/events', '/api/telebey/security/incidents/1']) {
    assert.equal((await site.ask('GET', path)).status, 401, path);
    assert.equal((await site.ask('GET', path, { as: amal })).status, 401, path);
    assert.equal((await admin('GET', path, undefined, { as: eddy })).status, 403, path);
    assert.equal((await site.fromAdmin('GET', path, { as: site.admin(), secret: 'another-secret-another-secret-another' })).status, 401, path);
  }
});

test('passwords for Admin are tried from one address: it is shut out and everybody hears it', async () => {
  for (let i = 0; i < 3; i++) await wrongPassword(`name${i}`, '203.0.113.20');
  await wait(150);
  assert.deepEqual(await incidents('admin-passwords'), [], 'three different names can be a mistake');
  await wrongPassword('name3', '203.0.113.20');
  const [incident] = await opened('admin-passwords');
  assert.deepEqual([incident.subject, incident.level, incident.state, incident.events], ['203.0.113.20', 'high', 'open', 4]);
  const got = await until(async () => { const i = await read(incident.id); return i.lines.some((l) => l.kind === 'did') && i; });
  assert.match(got.lines.find((l) => l.kind === 'did').text, /203\.0\.113\.20 is shut out for an hour/);
  assert.equal((await site.ask('GET', '/en', { headers: { 'x-real-ip': '203.0.113.20', 'x-geo-test': 'AE' } })).status, 403);
  assert.equal(got.lines.filter((l) => l.kind === 'event').length, 4, 'the lines themselves are kept with it');

  const call = await alarm('Passwords for Admin are being tried');
  assert.ok(call.signed && call.late < 60_000, 'with a signature that fits');
  assert.equal(call.page, `https://admin.example.com/telebey/security?incident=${incident.id}`);
  assert.match(call.text, /What the server did:\n- 203\.0\.113\.20 is shut out/);
  assert.match(call.text, /What you do now:\n1\. /);
  const mails = await until(() => { const some = mail.messages.filter((m) => m.subject === 'Telebey alarm: Passwords for Admin are being tried from 203.0.113.20'); return some.length === 2 && some; });
  assert.deepEqual(mails.flatMap((m) => m.to).sort(), ['boss@example.com', 'night@example.com']);
  assert.match(mails[0].text, /Look at it: https:\/\/admin\.example\.com\/telebey\/security\?incident=/);
  const post = await until(() => slack.posts.find((p) => p.raw.includes('Passwords for Admin')));
  assert.equal(post.channel, 'C0INCIDENTS');
  assert.ok(post.raw.includes(`/telebey/security?incident=${incident.id}`));
});

test('the next lines go into the one that is open, and nobody is woken up again', async () => {
  const calls = hook.calls.length;
  for (let i = 0; i < 3; i++) await wrongPassword('name9', '203.0.113.20');
  await until(async () => (await incidents('admin-passwords'))[0].events === 7);
  assert.equal((await incidents('admin-passwords')).length, 1);
  assert.equal(hook.calls.length, calls);
});

test('the sign-in of an administrator on another device: they are signed out everywhere', async () => {
  const [stolen, other] = [site.admin(), site.admin()];
  const db = site.db();
  db.exec("UPDATE telebey_admin_passes SET kind = 'apple blink'");
  db.close();
  const ask = (as, agent) => site.fromAdmin('GET', '/api/telebey/status', { as, agent, address: '203.0.113.30' });
  assert.equal((await ask(stolen, MAC)).status, 200);
  assert.equal((await ask(stolen, WINDOWS)).status, 401);
  const [incident] = await opened('admin-stolen');
  assert.deepEqual([incident.level, incident.subject], ['critical', 'boss']);
  await until(async () => (await ask(other, MAC)).status === 401);
  assert.match((await alarm('The sign-in of boss for Admin')).text, /boss is signed out of Admin everywhere/);
});

test('one copied sign-in ends by itself, and after the second one everything of that customer does', async () => {
  const first = await copied('noor', '203.0.113.40');
  await wait(100);
  assert.deepEqual(await incidents('member-copied'), []);
  assert.equal((await visit(first, PHONE)).status, 303, 'that sign-in is over');

  const phone = site.member('noor');
  await copied('noor', '203.0.113.41');
  const [incident] = await opened('member-copied');
  await until(async () => (await visit(phone, PHONE)).status === 303);
  const got = await until(async () => { const i = await read(incident.id); return i.lines.some((l) => l.kind === 'did') && i; });
  assert.match(got.lines.find((l) => l.kind === 'did').text, /authentic:noor is signed out on \d devices?, and can sign in again/);
  assert.deepEqual([got.members, got.names], [['authentic:noor'], { 'authentic:noor': 'noor@example.com' }]);
  const again = site.member('noor');
  const { items } = (await site.ask('GET', '/api/telebey/notices', { as: again })).json;
  assert.ok(items.some((n) => n.title === 'We signed you out everywhere'), JSON.stringify(items));
  const post = await until(() => slack.posts.find((p) => p.raw.includes('keeps being copied')));
  assert.ok(!post.raw.includes('noor'), 'who it was stays in Admin');
});

test('the same with several customers is something else: then the site leaks', async () => {
  await copied('omar', '203.0.113.42');
  await copied('sara', '203.0.113.43');
  const [incident] = await opened('members-copied');
  assert.equal(incident.level, 'critical');
});

test('somebody who tries three different ways in is one burglar', async () => {
  await wrongPassword('boss', '203.0.113.60');
  await copied('lina', '203.0.113.60');
  for (let i = 0; i < 12; i++) await site.ask('GET', '/.env', { headers: { 'x-real-ip': '203.0.113.60' } });
  const [incident] = await opened('one-burglar');
  assert.equal(incident.subject, '203.0.113.60');
  const got = await read(incident.id);
  assert.ok(got.lines.some((l) => l.kind === 'proof' && /What 203\.0\.113\.60 asked for before this:[\s\S]*GET \/\.env/.test(l.text)), 'what it tried is kept');
  assert.ok(got.lines.some((l) => l.kind === 'proof' && /Where authentic:lina signed in:\n.*Safari \(iPhone\).*ended .* \(moved\)/.test(l.text)));
});

test('a report with a wrong signature: three in a day are looked at', async () => {
  const send = (headers) => site.ask('POST', '/api/payments/stripe', { body: { type: 'x' }, headers });
  for (let i = 0; i < 5; i++) assert.equal((await send({})).status, 400);
  await wait(100);
  assert.deepEqual(await incidents('webhooks'), [], 'without any signature it is only somebody looking around');
  for (let i = 0; i < 3; i++) assert.equal((await send({ 'stripe-signature': 't=1,v1=abc' })).status, 400);
  await opened('webhooks');
});

test('a person takes it, writes something down and closes it', async () => {
  const [{ id }] = await incidents('webhooks');
  assert.equal((await doing(id, { action: 'look' })).json.state, 'looking');
  assert.equal((await doing(id, { action: 'note', text: '  ' })).status, 400);
  const noted = (await doing(id, { action: 'note', text: 'It was my own test.' })).json;
  assert.ok(noted.lines.some((l) => l.kind === 'note' && l.who === 'boss' && l.text === 'It was my own test.'));
  const closed = (await doing(id, { action: 'close', outcome: 'over', text: 'Done.' })).json;
  assert.deepEqual([closed.state, closed.closedBy, closed.outcome], ['closed', 'boss', 'over']);
  assert.equal((await doing(id, { action: 'open' })).json.state, 'looking');
  assert.equal((await doing(id, { action: 'close', outcome: 'over' })).json.state, 'closed');
  assert.equal((await doing(99999, { action: 'look' })).status, 404);
  assert.equal((await doing(id, { action: 'explode' })).status, 400);
});

test('from the incident somebody shuts out an address or signs out a customer, but only the ones in it', async () => {
  const [{ id }] = await incidents('member-copied');
  assert.equal((await doing(id, { action: 'shut-out', value: '8.8.8.8', hours: 24 })).status, 400);
  assert.equal((await doing(id, { action: 'end-member', value: 'authentic:amal' })).status, 400);
  const phone = site.member('noor');
  const res = await doing(id, { action: 'end-member', value: 'authentic:noor' });
  assert.equal(res.status, 200, res.text);
  assert.equal((await visit(phone, PHONE)).status, 303);
  const shut = await doing(id, { action: 'shut-out', value: '203.0.113.41', hours: 24 });
  assert.ok(shut.json.lines.some((l) => l.kind === 'did' && l.who === 'boss' && /203\.0\.113\.41 is shut out for 24 hours/.test(l.text)));
  assert.equal((await site.ask('GET', '/en', { headers: { 'x-real-ip': '203.0.113.41', 'x-geo-test': 'AE' } })).status, 403);
});

test('doing something asks for a second step from the last ten minutes', async () => {
  const [{ id }] = await incidents('member-copied');
  const as = site.admin();
  await site.ahead(0.25);
  const res = await site.fromAdmin('POST', `/api/telebey/security/incidents/${id}`, { as, body: { action: 'look' }, agent: MAC });
  assert.deepEqual([res.status, res.json.code], [401, 'CONFIRM']);
  assert.equal((await site.fromAdmin('GET', '/api/telebey/security', { as, agent: MAC })).status, 200, 'looking doesn’t');
});

test('the file of an incident shows later that nobody changed it', async () => {
  const [{ id }] = await incidents('admin-stolen');
  const { signsWith } = await security();
  const res = await admin('GET', `/api/telebey/security/incidents/${id}?file`);
  assert.match(res.headers.get('content-disposition'), /attachment; filename="telebey-incident-\d+\.txt"/);
  const file = join(site.dir, 'incident.txt');
  const check = (text, ...key) => {
    writeFileSync(file, text);
    const { status, stdout, stderr } = spawnSync(process.execPath, [resolve(import.meta.dirname, '../scripts/check-evidence.mjs'), file, ...key], { encoding: 'utf8' });
    return `${status} ${stdout}${stderr}`;
  };
  assert.match(check(res.text), /^0 GOOD/);
  assert.match(check(res.text, signsWith), /^0 GOOD/);
  assert.match(check(res.text, 'x'.repeat(43)), /^1 ANOTHER KEY/);
  assert.match(check(res.text.replace('boss', 'eddy')), /^1 CHANGED/);
  assert.match(check(res.text.slice(0, 500)), /^1 [\s\S]*has no signature/);
  const { lines } = JSON.parse(res.text.split('\n-----BEGIN')[0]);
  assert.ok(lines.some((l) => l.event?.kind === 'admin.moved' && l.event.seal), 'with the lines of the log and their seals');
});

test('“nothing was wrong” keeps the same thing quiet for a month, and “solved” doesn’t', async () => {
  const guess = async () => { for (let i = 0; i < 4; i++) await wrongPassword(`somebody${i}`, '203.0.113.70'); };
  await guess();
  const of = async () => (await incidents('admin-passwords')).filter((i) => i.subject === '203.0.113.70');
  let [first] = await until(async () => { const found = await of(); return found.length && found; });
  await doing(first.id, { action: 'close', outcome: 'over' });
  await wait(20);
  await guess();
  await until(async () => (await of()).length === 2);
  const [second] = (await of()).filter((i) => i.state !== 'closed');
  await doing(second.id, { action: 'close', outcome: 'false', text: 'Our own office.' });
  await guess();
  await wait(200);
  assert.equal((await of()).length, 2);
  await site.ahead(31 * 24);
  await guess();
  await until(async () => (await of()).length === 3);
});

test('the log of everything can be searched and saved', async () => {
  const { events, names } = (await admin('GET', '/api/telebey/security/events?address=203.0.113.60')).json;
  assert.ok(events.length >= 3 && events.every((e) => e.address === '203.0.113.60' && e.text));
  assert.deepEqual(names, { 'authentic:lina': 'lina@example.com' });
  const high = (await admin('GET', '/api/telebey/security/events?level=critical')).json.events;
  assert.ok(high.length && high.every((e) => e.level === 'critical'));
  const file = await admin('GET', '/api/telebey/security/events?file=1&kind=member.');
  const rows = file.text.trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(rows.length && rows.every((r) => r.kind.startsWith('member.') && r.seal));
  for (const nonsense of ['before=1e309', 'before=-1', 'before=x', 'level=x', 'kind=%27%25']) assert.equal((await admin('GET', `/api/telebey/security/events?${nonsense}`)).status, 200, nonsense);
  for (const id of ['x', '1e309', '1.5', '-1', '%27']) assert.equal((await admin('GET', `/api/telebey/security/incidents/${id}`)).status, 404, id);
});

test('every line and every incident is still right after all of this', async () => {
  const { log } = (await admin('POST', '/api/telebey/security', { action: 'check-log' })).json;
  assert.deepEqual([log.broken, log.endGone], [[], false]);
  assert.ok(!/\[incidents\]|\[alarm\]|\[security\] could/.test(site.log), site.log.match(/.*\[(incidents|alarm)\].*/)?.[0]);
});
