// The security log: whoever gets into the database can't change it without somebody noticing.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { keyFor, ringOf } from './kit/keys.mjs';
import { openSite, until } from './kit/site.mjs';

let site, admin;
before(async () => {
  site = await openSite();
  admin = site.admin();
  // Every question of an administrator that changes something is a line.
  for (const name of ['one', 'two', 'three', 'four']) await shut(name);
  await until(() => lines().length >= 5);
});
after(() => site?.close());

const shut = (why) => site.ask('POST', '/api/telebey/firewall', { as: admin, body: { action: 'shut', address: '203.0.113.7', hours: 1, why } });
const db = (work) => {
  const open = site.db();
  try { return work(open); } finally { open.close(); }
};
const lines = () => db((d) => d.prepare('SELECT * FROM telebey_security_events ORDER BY n').all());
const found = (kind) => lines().filter((l) => l.kind === kind);
const look = async () => {
  const res = await site.ask('POST', '/api/telebey/security', { as: admin, body: { action: 'check-log' } });
  assert.equal(res.status, 200, res.text);
  return res.json;
};
const COLUMNS = ['at', 'kind', 'level', 'who', 'address', 'country', 'target', 'details'];
/** The way a line has always been sealed. */
const seal = (dir, before, line) => createHmac('sha256', keyFor(ringOf(dir)[0], 'security log')).update(JSON.stringify([before, ...COLUMNS.map((c) => line[c])])).digest('base64url');

test('a log that nobody touched is whole', async () => {
  const { log, incidents } = await look();
  assert.deepEqual([log.broken, log.endGone], [[], false]);
  assert.ok(log.lines >= 5);
  assert.deepEqual(incidents, []);
  assert.equal(found('log.guarded').length, 1);
  assert.ok(lines().some((l) => l.kind === 'admin.audit' && l.who === 'boss' && l.details.includes('FIREWALL_SHUT')), 'it says which administrator it was');
});

test('a line that somebody changed is noticed, and said once', async () => {
  const mine = found('admin.audit')[1];
  db((d) => d.prepare("UPDATE telebey_security_events SET who = 'somebody else' WHERE n = ?").run(mine.n));
  const { log } = await look();
  assert.deepEqual(log.broken.map((b) => b.n), [mine.n]);
  const [incident] = await until(async () => (await look()).incidents);
  assert.deepEqual([incident.rule, incident.level, incident.state], ['log', 'critical', 'open']);
  await look();
  assert.equal(found('log.broken').length, 1, 'it stays wrong, but nobody has to hear that every day');
});

test('so is a line that is gone, and one that was slipped in', async () => {
  const [, , gone, after] = found('admin.audit');
  db((d) => d.prepare('DELETE FROM telebey_security_events WHERE n = ?').run(gone.n));
  let { log } = await look();
  assert.ok(log.broken.some((b) => b.n === after.n), 'the one after it doesn’t fit any more');
  const count = log.broken.length;
  db((d) => d.prepare("INSERT INTO telebey_security_events (n, at, kind, level, who, address, country, target, details, seal) VALUES (?, ?, 'admin.audit', 'info', 'eddy', '', '', '', '{}', 'made-up')").run(gone.n, gone.at));
  ({ log } = await look());
  assert.ok(log.broken.some((b) => b.n === gone.n));
  assert.equal(log.broken.length, count + 1);
});

test('when the newest lines are gone, that is noticed at the next one', async () => {
  const before = found('log.broken').length;
  await shut('five');
  await until(() => found('admin.audit').length >= 5);
  const all = lines();
  db((d) => d.prepare('DELETE FROM telebey_security_events WHERE n >= ?').run(all.at(-1).n));
  await shut('six');
  await until(() => found('log.broken').length > before);
  assert.match(found('log.broken').at(-1).details, /The lines before this one are gone/);
  assert.equal((await look()).log.endGone, false, 'from here on the end fits again');
});

test('also when nothing happens after it', async () => {
  db((d) => d.prepare('DELETE FROM telebey_security_events WHERE n = ?').run(lines().at(-1).n));
  assert.equal((await look()).log.endGone, true);
  await until(() => found('log.broken').some((l) => l.target === 'the last lines'));
  assert.equal((await look()).log.endGone, false);
});

test('a log from before it had a mark at the end is taken over without an alarm', async () => {
  await site.stop();
  const at = new Date(Date.now() - 3_600_000).toISOString();
  db((d) => {
    d.exec("DELETE FROM telebey_security_events; DELETE FROM telebey_incidents; DELETE FROM telebey_incident_lines; DELETE FROM telebey_meta WHERE key LIKE 'security_log%'");
    let before = '';
    for (const who of ['authentic:amal', 'authentic:ben', 'authentic:amal']) {
      const line = { at, kind: 'member.signed-in', level: 'info', who, address: '', country: 'AE', target: '', details: '{}' };
      before = seal(site.dir, before, line);
      d.prepare(`INSERT INTO telebey_security_events (${COLUMNS.join(', ')}, seal) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...COLUMNS.map((c) => line[c]), before);
    }
  });
  await site.start();
  await shut('seven');
  await until(() => found('log.guarded').length === 1);
  const { log, incidents } = await look();
  assert.deepEqual([log.broken, log.endGone, found('log.broken').length, incidents.length], [[], false, 0, 0]);

  // Not twice: whoever takes the mark away later to do this again is noticed.
  db((d) => d.prepare("DELETE FROM telebey_meta WHERE key = 'security_log_end'").run());
  await shut('eight');
  await until(() => found('log.broken').length === 1);
});

test('old lines go after half a year, and the rest can still be checked', async () => {
  await site.stop();
  db((d) => {
    d.exec("DELETE FROM telebey_security_events; DELETE FROM telebey_meta WHERE key LIKE 'security_log%'");
    let before = '';
    for (const days of [400, 200, 10]) {
      const line = { at: new Date(Date.now() - days * 86_400_000).toISOString(), kind: 'member.signed-in', level: 'info', who: `authentic:${days}`, address: '', country: 'AE', target: '', details: '{}' };
      before = seal(site.dir, before, line);
      d.prepare(`INSERT INTO telebey_security_events (${COLUMNS.join(', ')}, seal) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...COLUMNS.map((c) => line[c]), before);
    }
  });
  // The first cleaning is 45 seconds after the start. Here it comes sooner.
  const quick = await openSite({ dir: site.dir, speed: 60 });
  try {
    await until(() => !lines().some((l) => l.who === 'authentic:200'));
    assert.ok(lines().some((l) => l.who === 'authentic:10'));
    const { log } = await quick.ask('POST', '/api/telebey/security', { as: quick.admin(), body: { action: 'check-log' } }).then((r) => r.json);
    assert.deepEqual([log.broken, log.endGone], [[], false]);
  } finally {
    await quick.stop();
    quick.others.stop();
  }
});
