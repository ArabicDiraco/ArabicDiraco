// What the server looks at by the clock: its own files, the backups, errors, and how much is refused.
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { newIdentity } from '../src/lib/server/age.ts';
import { openSite, until, wait } from './kit/site.mjs';

const root = mkdtempSync(join(tmpdir(), 'telebey-watch-'));
const nowhere = join(root, 'a file, not a folder');
let site;
before(async () => {
  writeFileSync(nowhere, 'x');
  // An hour takes a second here.
  site = await openSite({ speed: 3600, copy: true, env: { ADDRESS_HEADER: 'x-real-ip', BACKUP_DIR: nowhere } });
});
after(async () => {
  try { await site?.close(); } finally { rmSync(root, { recursive: true, force: true }); }
});

const ask = async (s, method, path, body) => {
  const res = await s.ask(method, path, { as: s.admin(), body });
  assert.equal(res.status, 200, res.text);
  return res.json;
};
const security = (s = site) => ask(s, 'GET', '/api/telebey/security');
const incident = (rule, s = site) => until(async () => (await security(s)).incidents.find((i) => i.rule === rule));
const events = async (kind) => (await ask(site, 'GET', `/api/telebey/security/events?kind=${kind}`)).events;

test('the site knows which version it is, and says so once', async () => {
  const { version } = await until(async () => { const s = await security(); return s.version && s; });
  assert.match(version, /^[0-9a-f]{12}$/);
  await site.stop();
  await site.start();
  assert.equal((await until(async () => { const s = await security(); return s.version && s; })).version, version);
  assert.equal((await events('site.version')).length, 1);
});

test('a file of the site that somebody changes while it runs is a very bad sign', async () => {
  await wait(1500);
  assert.equal((await events('site.changed')).length, 0, 'nothing changes by itself');
  appendFileSync(join(site.build, 'handler.js'), '\n// Something that doesn’t belong here.\n');
  writeFileSync(join(site.build, 'client', 'free.html'), 'Sign in here');
  const found = await incident('changed');
  assert.equal(found.level, 'critical');
  const { lines } = await ask(site, 'GET', `/api/telebey/security/incidents/${found.id}`);
  assert.match(JSON.stringify(lines), /client\/free\.html/);
  assert.match(JSON.stringify(lines), /handler\.js/);
  const count = (await events('site.changed')).length;
  await wait(1500);
  assert.equal((await events('site.changed')).length, count, 'it is said once');
});

test('backups that fail, and no good one for a long time', async () => {
  await ask(site, 'POST', '/api/telebey/backups', { action: 'key', key: newIdentity().recipient });
  await ask(site, 'POST', '/api/telebey/backups', { action: 'run' });
  await until(async () => (await events('backup.failed')).length === 1);
  assert.ok(!(await security()).incidents.some((i) => i.rule === 'backup-failed'), 'once can happen');
  await until(async () => !(await ask(site, 'GET', '/api/telebey/backups')).running);
  await ask(site, 'POST', '/api/telebey/backups', { action: 'run' });
  await incident('backup-failed');
  await site.ahead(72);
  await incident('backup-late');
});

test('when the site goes wrong for many visitors, somebody hears it', async () => {
  const db = site.db();
  db.exec('ALTER TABLE telebey_community_posts RENAME TO gone');
  db.close();
  const go = async (n) => { for (let i = 0; i < n; i++) assert.equal((await site.ask('GET', '/api/telebey/community')).status, 500); };
  await go(29);
  assert.ok(!(await security()).incidents.some((i) => i.rule === 'errors'));
  await go(1);
  const found = await incident('errors');
  const { lines } = await ask(site, 'GET', `/api/telebey/security/incidents/${found.id}`);
  assert.match(JSON.stringify(lines), /no such table/, 'and what the last one was');
});

test('an attack with everything they have', async () => {
  // A minute takes a second here.
  const busy = await openSite({ speed: 60, env: { ADDRESS_HEADER: 'x-real-ip' } });
  try {
    let left = 1700;
    await Promise.all(Array.from({ length: 40 }, async (_, i) => { while (left-- > 0) await busy.ask('GET', '/.env', { headers: { 'x-real-ip': `203.0.113.${i}` } }); }));
    await incident('attack', busy);
    const { refused } = await security(busy);
    assert.ok(refused.reduce((n, r) => n + r.n, 0) >= 1500, JSON.stringify(refused));
    const line = JSON.parse(busy.log.split('\n').find((l) => l.startsWith('{"log":"telebey-firewall"')));
    assert.ok(line.refused > 0 && line.addresses > 0 && Object.keys(line.most).length <= 5, 'for a system outside that keeps the logs');
    assert.equal((await busy.ask('GET', '/en', { headers: { 'x-real-ip': '198.51.100.1', 'x-geo-test': 'AE' } })).status, 200, 'everybody else goes on');
  } finally {
    await busy.close();
  }
});
