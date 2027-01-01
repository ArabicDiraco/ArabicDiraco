// An alarm that nobody gets is no alarm. So it is tried again, Admin shows whether it arrived, and there is never a flood of them.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { mailbox, receiver } from './kit/alarms.mjs';
import { openSite, until, wait } from './kit/site.mjs';

const LINK = 'link-secret-link-secret-link-secret-12';
let site, mail, hook;
before(async () => {
  [mail, hook] = await Promise.all([mailbox(), receiver('hook-secret')]);
  site = await openSite({
    speed: 60,
    env: {
      ADDRESS_HEADER: 'x-real-ip', ADMIN_LINK_SECRET: LINK, SMTP_URL: mail.url, MAIL_FROM: 'site@example.com', SECURITY_EMAIL: 'boss@example.com',
      SECURITY_WEBHOOK_URL: hook.url, SECURITY_WEBHOOK_SECRET: 'hook-secret'
    }
  });
});
after(async () => {
  try { await site?.close(); } finally { mail?.stop(); hook?.stop(); }
});

const admin = (method, path, body, more = {}) => site.fromAdmin(method, path, { as: site.admin(), body, address: '198.51.100.1', ...more });
const security = async () => (await admin('GET', '/api/telebey/security')).json;
const guess = async (address) => { for (let i = 0; i < 4; i++) await admin('POST', '/api/telebey/admin/report', { what: 'wrong', account: `name${i}` }, { address }); };
const alarmsCheck = async () => (await admin('GET', '/api/telebey/golive')).json.checks.find((c) => c.name === 'Alarms');

test('a test goes everywhere, and Admin shows that it arrived', async () => {
  const { alarms } = (await admin('POST', '/api/telebey/security', { action: 'test' })).json;
  assert.deepEqual(alarms.places, { mail: ['boss@example.com'], mailWorks: true, slack: '', hook: new URL(hook.url).host, from: 'high' });
  assert.deepEqual(alarms.last.map((a) => [a.place, a.ok]).sort(), [['127.0.0.1:' + new URL(hook.url).port, true], ['boss@example.com', true]]);
  assert.match(hook.calls[0].text, /A test by boss\. Alarms arrive here\./);
  assert.ok(hook.calls[0].signed);
  assert.match(mail.messages[0].subject, /A test by boss/);
  const check = await alarmsCheck();
  assert.equal(check.state, 'ok');
  assert.match(check.text, /boss@example\.com, 127\.0\.0\.1/);
});

test('what doesn’t arrive is tried again, and is an incident itself when it still fails', async () => {
  hook.answer = 500;
  const before = hook.calls.length;
  await guess('203.0.113.1');
  // With this clock the third try comes after a quarter of a second instead of fifteen.
  await until(() => hook.calls.length === before + 3);
  const failed = await until(async () => (await security()).incidents.find((i) => i.rule === 'alarm-failed'));
  assert.equal(failed.level, 'medium');
  const { alarms } = await security();
  assert.ok(alarms.last.some((a) => !a.ok && a.why === 'It answered 500.'));
  assert.ok(alarms.last.some((a) => a.ok && a.place === 'boss@example.com' && /Passwords for Admin/.test(a.title)), 'the email did arrive');
  await wait(400);
  assert.equal(hook.calls.length, before + 3, 'an alarm about an alarm would never end');
  hook.answer = 200;
});

test('a mailbox that is full is said as it is', async () => {
  mail.full = true;
  await guess('203.0.113.2');
  await until(async () => (await security()).alarms.last.some((a) => a.place === 'boss@example.com' && !a.ok && /full/i.test(a.why)));
  mail.full = false;
});

test('after ten in an hour it stops, and the next hour it starts again', async () => {
  for (let i = 10; i < 22; i++) await guess(`203.0.113.${i}`);
  const { incidents, alarms } = await until(async () => { const s = await security(); return s.incidents.filter((i) => i.rule === 'admin-passwords').length >= 14 && s.alarms.last[0].place === '' && s; });
  assert.ok(incidents.length >= 14, 'all of them are in Admin');
  assert.match(alarms.last[0].why, /there were 10 in the last hour already/);
  const calls = hook.calls.length;
  await site.ahead(1.1);
  await guess('203.0.113.99');
  await until(() => hook.calls.length === calls + 1);
});

test('a very bad one that nobody looks at is said again after an hour, once', async () => {
  // Here the server looks every second whether an hour is over.
  const fast = await openSite({ speed: 3600, env: { ADDRESS_HEADER: 'x-real-ip', SECURITY_WEBHOOK_URL: hook.url, SECURITY_WEBHOOK_SECRET: 'hook-secret' } });
  try {
    const db = fast.db();
    const now = new Date(fast.now()).toISOString();
    db.prepare("INSERT INTO telebey_incidents (rule, subject, level, title, opened_at, last_at) VALUES ('changed', '', 'critical', 'Files of the site were changed while it was running', ?, ?)").run(now, now);
    db.close();
    const said = () => hook.calls.filter((c) => c.title.startsWith('Nobody looked at this yet: Files of the site'));
    await wait(1500);
    assert.equal(said().length, 0, 'an hour isn’t over yet');
    await fast.ahead(1.1);
    await until(() => said().length === 1);
    assert.match(said()[0].text, /Otherwise somebody is on the server/);
    await fast.ahead(2);
    await wait(1500);
    assert.equal(said().length, 1);
  } finally {
    await fast.close();
  }
});

test('without a place to go, Go Live says so and Admin shows what would have been sent', async () => {
  const quiet = await openSite({ env: { ADDRESS_HEADER: 'x-real-ip', ADMIN_LINK_SECRET: LINK } });
  try {
    const ask = (method, path, body) => quiet.fromAdmin(method, path, { as: quiet.admin(), body, address: '203.0.113.5' });
    for (let i = 0; i < 4; i++) await ask('POST', '/api/telebey/admin/report', { what: 'wrong', account: `name${i}` });
    const last = await until(async () => (await ask('GET', '/api/telebey/security')).json.alarms.last[0]);
    assert.deepEqual([last.ok, last.place], [false, '']);
    assert.match(last.why, /There is nobody to tell/);
    assert.equal((await ask('GET', '/api/telebey/golive')).json.checks.find((c) => c.name === 'Alarms').state, 'must');
  } finally {
    await quiet.close();
  }
});
