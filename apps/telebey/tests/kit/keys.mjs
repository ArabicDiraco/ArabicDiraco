// How the site locks its data, written a second time from the description instead of from its code. So a mistake there shows up here.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const here = createRequire(import.meta.url);
/** @type {any} */
const Database = createRequire(here.resolve('@libsql/client'))('libsql');

export const DATA_KEY = Buffer.from('test-key-test-key-test-key-12345').toString('base64');
export const SESSION_SECRET = 'local-test-secret-local-test-secret-1234';

/** nonce 12 | seal 16 | locked bytes */
export function unlock(key, locked, about) {
  const d = createDecipheriv('aes-256-gcm', key, locked.subarray(0, 12)).setAAD(Buffer.from(about)).setAuthTag(locked.subarray(12, 28));
  return Buffer.concat([d.update(locked.subarray(28)), d.final()]);
}
export function lock(key, plain, about) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(about));
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}

/** The keyring of a site, the oldest key first. */
export function ringOf(dir, dataKey = DATA_KEY) {
  const wrap = Buffer.from(dataKey, 'base64');
  const { keys } = JSON.parse(readFileSync(join(dir, '.data/keyring'), 'utf8'));
  return keys.map((k) => ({ id: k.id, key: unlock(wrap, Buffer.from(k.key, 'base64url'), `keyring ${k.id}`) }));
}
export const keyFor = (ringKey, purpose) => Buffer.from(hkdfSync('sha256', ringKey.key, 'telebey', purpose, 32));

/** The database of a site. Throws when `ringKey` doesn't open it. */
export function openDb(dir, ringKey = ringOf(dir).at(-1), file = join(dir, '.data/telebey.db')) {
  const db = new Database(file, { encryptionKey: keyFor(ringKey, 'database').toString('hex') });
  // The site can be writing.
  db.exec('PRAGMA busy_timeout = 5000');
  db.prepare('SELECT COUNT(*) FROM sqlite_master').get();
  return db;
}

export const ownerFolder = (userId) => createHash('sha256').update(userId).digest('hex').slice(0, 24);
export const cloudPath = (dir, userId, name) => join(dir, '.data/cloud', ownerFolder(userId), name);
const PIECE = 64 * 1024;
const stem = (name) => name.split('.')[0] + (name.endsWith('.thumb') ? '.thumb' : '');
/** A file of Cloud as it lies on the disk. */
export function openFile(ring, name, bytes) {
  if (bytes.subarray(0, 4).toString() !== 'TBC1') throw new Error('not locked');
  const ringKey = ring.find((k) => k.id === bytes.toString('hex', 4, 8));
  const front = unlock(keyFor(ringKey, 'cloud files'), bytes.subarray(8, 76), `cloud file ${stem(name)}`);
  const parts = [];
  for (let at = 76, n = 0; at < bytes.length; at += PIECE + 28, n++) parts.push(unlock(front.subarray(0, 32), bytes.subarray(at, at + PIECE + 28), String(n)));
  const all = Buffer.concat(parts);
  if (all.length !== Number(front.readBigUInt64BE(32))) throw new Error('cut short');
  return all;
}

/** One secret in the database, such as the key of a SIM. */
export function openSecret(ring, purpose, value, about) {
  const [, id, body] = /^tb1:([0-9a-f]{8}):([\w-]+)$/.exec(value);
  return unlock(keyFor(ring.find((k) => k.id === id), purpose), Buffer.from(body, 'base64url'), `${purpose} ${about}`).toString();
}
export const ringIdOf = (value) => /^tb1:([0-9a-f]{8}):/.exec(value)?.[1];

/** The site makes a table when it first needs it. A test can be earlier. */
function sureOf(db, file, table) {
  const code = readFileSync(join(import.meta.dirname, '../../src/lib/server', file), 'utf8');
  db.exec(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\([\\s\\S]*?\\n?\\s*\\)(?=[\`'])`).exec(code)[0]);
}

/** The cookie of somebody who signed in, with everything that belongs to it in the database. It has another name on a site with https. */
export function signIn(dir, name, { email = `${name}@example.com`, sure = true, time = Date.now(), https = false } = {}) {
  const db = openDb(dir, ringThatOpens(dir));
  const now = new Date(time).toISOString();
  const id = randomBytes(18).toString('base64url');
  const salt = randomBytes(18).toString('base64url');
  const user = `authentic:${name}`;
  sureOf(db, 'sessions.ts', 'telebey_sessions');
  sureOf(db, 'ownEmail.ts', 'telebey_emails');
  db.prepare(
    `INSERT INTO telebey_sessions (id, user_id, email, login_json, salt, round, round_at, used_at, kind, app, system, created_at, seen_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, NULL, '', '', '', ?, ?)`
  ).run(id, user, email, JSON.stringify({ subject: name, email, channel: 'app', approvedAt: now }), salt, now, now, now);
  if (sure) db.prepare("INSERT OR REPLACE INTO telebey_emails (email, user_id, how, confirmed_at) VALUES (?, ?, 'code', ?)").run(email, user, now);
  db.close();
  const secret = Buffer.from(hkdfSync('sha256', SESSION_SECRET, 'telebey', 'member sessions', 32));
  return { id: user, email, cookie: `${https ? '__Host-telebey_session' : 'diraco_authentic_session'}=${id}.1.${createHmac('sha256', secret).update(`${id}.1.${salt}`).digest('base64url')}` };
}

/** What an administrator has after the second step. */
export function adminPass(dir, { who = '1', name = 'boss', time = Date.now() } = {}) {
  const db = openDb(dir, ringThatOpens(dir));
  const id = randomBytes(12).toString('base64url');
  const secret = randomBytes(32).toString('base64url');
  const now = new Date(time).toISOString();
  const seal = createHmac('sha256', keyFor(ringOf(dir)[0], 'admin passes')).update(`${id} ${secret}`).digest('base64url');
  db.prepare("INSERT INTO telebey_admin_passes (id, admin_id, secret, how, kind, device, address, created_at, confirmed_at, seen_at) VALUES (?, ?, ?, 'test', '', 'test', '', ?, ?, ?)").run(id, who, seal, now, now, now);
  db.prepare("INSERT OR IGNORE INTO telebey_admin_people (id, name, role, admin, seen_at) VALUES (?, ?, 'Admin', 1, ?)").run(who, name, now);
  db.close();
  return `${id}.${secret}`;
}

/** The database gets a new key at the next start, so until then an older one opens it. */
export function ringThatOpens(dir) {
  for (const k of ringOf(dir).reverse()) {
    try {
      openDb(dir, k).close();
      return k;
    } catch (err) {
      if (err.code !== 'SQLITE_NOTADB') throw err;
    }
  }
  throw new Error('No key of the keyring opens the database.');
}
