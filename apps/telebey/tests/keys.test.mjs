// What lies on the disk can't be read without the key, a new key gets onto everything, and what somebody changed isn't given out.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { cloudPath, openDb, openFile, openSecret, ringIdOf, ringOf, ringThatOpens } from './kit/keys.mjs';
import { openSite, until } from './kit/site.mjs';

const C = '/api/telebey/cloud';
const IMSI = '901700000000001';
const K = '465B5CE8B199B49FAA5F0A2EE238A6BC';
const OPC = 'E8ED289DEBA952E4283B54E88E6183CA';
const photo = randomBytes(200_000);
let site, amal, admin;
const rowOf = (hash) => { const db = site.db(); const r = db.prepare('SELECT * FROM telebey_cloud_files WHERE hash = ?').get(hash); db.close(); return r; };
const sent = async (name, bytes) => {
  const { status, json } = await site.upload(amal, name, bytes);
  assert.equal(status, 201, JSON.stringify(json));
  return json.uploaded[0].hash;
};
const get = (hash) => site.ask('GET', `${C}/file/${hash}`, { as: amal });

before(async () => {
  site = await openSite();
  amal = site.member('amal');
  admin = site.admin();
});
after(() => site?.close());

test('nothing on the disk can be read without the key', async () => {
  const hash = await sent('photo.zip', photo);
  const row = rowOf(hash);
  const file = readFileSync(cloudPath(site.dir, amal.id, row.storage_name));
  assert.ok(!file.includes(photo.subarray(1000, 1032)));
  assert.deepEqual(openFile(ringOf(site.dir), row.storage_name, file), photo);

  const r = await site.ask('POST', '/api/telebey/subscribers', { as: admin, body: { imsi: IMSI, msisdn: '971500000001', k: K, opc: OPC } });
  assert.equal(r.status, 201, r.text);
  assert.ok(!r.text.includes(K));
  const db = site.db();
  const sim = db.prepare('SELECT * FROM telebey_subscribers WHERE imsi = ?').get(IMSI);
  db.close();
  assert.equal(openSecret(ringOf(site.dir), 'sim keys', sim.k, `${IMSI} k`), K);

  const whole = readFileSync(join(site.dir, '.data/telebey.db'));
  for (const secret of ['SQLite format 3', 'amal@example.com', K, OPC, IMSI]) assert.ok(!whole.includes(secret), secret);
  assert.throws(() => openDb(site.dir, { key: randomBytes(32) }), { code: 'SQLITE_NOTADB' });
});

test('a new key gets onto files, secrets and the database, and everything keeps working', async () => {
  const hash = await sent('letter.txt', Buffer.from('Dear Amal'));
  const old = ringOf(site.dir).at(-1);
  assert.equal((await site.ask('POST', '/api/telebey/vault', { as: amal })).status, 401, 'a customer can’t do this');
  const r = await site.ask('POST', '/api/telebey/vault', { as: admin });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.keys, 2);
  const fresh = ringOf(site.dir).at(-1);
  assert.notEqual(fresh.id, old.id);
  await until(async () => (await site.ask('GET', '/api/telebey/vault', { as: admin })).json.filesToGo === 0);

  const file = readFileSync(cloudPath(site.dir, amal.id, rowOf(hash).storage_name));
  assert.equal(file.toString('hex', 4, 8), fresh.id);
  const db = site.db();
  const sim = db.prepare('SELECT * FROM telebey_subscribers WHERE imsi = ?').get(IMSI);
  db.close();
  assert.equal(ringIdOf(sim.k), fresh.id);
  assert.equal(ringIdOf(sim.opc), fresh.id);

  assert.equal(ringThatOpens(site.dir).id, old.id, 'the database follows at the next start');
  await site.stop();
  await site.start();
  assert.equal(ringThatOpens(site.dir).id, fresh.id);
  assert.throws(() => openDb(site.dir, old), { code: 'SQLITE_NOTADB' });

  assert.equal((await get(hash)).text, 'Dear Amal');
  const shown = await site.ask('POST', `/api/telebey/subscribers/${IMSI}/keys`, { as: admin });
  assert.deepEqual([shown.json.k, shown.json.opc], [K, OPC]);
});

test('a file from before the lock is locked at the start', async () => {
  const bytes = randomBytes(150_000);
  const hash = await sent('old.zip', bytes);
  const path = cloudPath(site.dir, amal.id, rowOf(hash).storage_name);
  await site.stop();
  writeFileSync(path, bytes);
  const db = site.db();
  db.prepare("DELETE FROM telebey_cloud_settings WHERE key = 'locked_with'").run();
  db.close();
  await site.start();
  await until(() => readFileSync(path).subarray(0, 4).toString() === 'TBC1');
  assert.deepEqual((await get(hash)).bytes, bytes);
});

test('after that, a file without a lock was put there by somebody else', async () => {
  const hash = await sent('mine.zip', randomBytes(5000));
  writeFileSync(cloudPath(site.dir, amal.id, rowOf(hash).storage_name), 'something else');
  const r = await get(hash);
  assert.equal(r.status, 404);
  assert.ok(!r.text.includes('something else'));
  const db = site.db();
  assert.ok(db.prepare("SELECT 1 FROM telebey_security_events WHERE kind = 'cloud.damaged'").get());
  db.close();
});

test('without its keys the site doesn’t start, and never makes new ones over the old', async () => {
  const other = await openSite();
  const ring = join(other.dir, '.data/keyring');
  try {
    await other.stop();
    const right = readFileSync(ring);
    await assert.rejects(other.start({ DATA_KEY: randomBytes(32).toString('base64') }), /DATA_KEY doesn’t open/);
    writeFileSync(ring, JSON.stringify({ v: 1, keys: [] }));
    await assert.rejects(other.start(), /doesn’t open/);
    rmSync(ring);
    await assert.rejects(other.start(), /is missing/);
    writeFileSync(ring, right);
    await other.start();
  } finally {
    await other.close();
  }
});
