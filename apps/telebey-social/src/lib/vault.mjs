import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Locks what people wrote and who they are, before it goes into the database or a backup.
 *
 * The key is DATA_KEY, or what is in the file DATA_KEY_FILE. Without one the chatbot makes a key next to the database: a copy of only
 * the database can't be read then, but whoever takes the whole folder can. DATA_KEY_OLD is the key from before, for as long as the
 * chatbot needs to lock everything with the new one.
 */

const BYTES = 32;
let ring = [];

function asKey(text, name) {
  const key = Buffer.from(String(text).trim(), 'base64');
  if (key.length !== BYTES) throw new Error(`${name} isn't a key of 32 bytes. Make one with: openssl rand -base64 32`);
  return { id: createHash('sha256').update('telebey social').update(key).digest('hex').slice(0, 8), key };
}
const derive = (key, purpose) => Buffer.from(hkdfSync('sha256', key, 'telebey social', purpose, BYTES));
const setting = (name) => (process.env[name] || '').trim();

/** Reads the keys, the one that locks new things first. `folder` is where the database is. */
export function openVault(folder) {
  const own = join(resolve(folder), 'data.key');
  const given = setting('DATA_KEY') || (setting('DATA_KEY_FILE') ? readFileSync(setting('DATA_KEY_FILE'), 'utf8') : '');
  if (!given && !existsSync(own)) {
    mkdirSync(resolve(folder), { recursive: true });
    writeFileSync(own, `${randomBytes(BYTES).toString('base64')}\n`, { mode: 0o600, flag: 'wx' });
    console.warn(`[telebey-social] DATA_KEY isn't set, so a key was made in ${own}. Set DATA_KEY before you go live, and keep a copy of it somewhere else.`);
  }
  const keys = [];
  if (given) keys.push(asKey(given, 'DATA_KEY'));
  if (setting('DATA_KEY_OLD')) keys.push(asKey(setting('DATA_KEY_OLD'), 'DATA_KEY_OLD'));
  if (existsSync(own)) {
    chmodSync(own, 0o600);
    keys.push(asKey(readFileSync(own, 'utf8'), own));
  }
  ring = keys.filter((k, i) => keys.findIndex((other) => other.id === k.id) === i);
}

export const newestKey = () => ring[0].id;
const keyOf = (id) => {
  const found = ring.find((k) => k.id === id);
  if (!found) throw new Error(`Locked with a key that isn't here (${id}). Put the right one in DATA_KEY.`);
  return found.key;
};

/** `about` says where it belongs, so nobody can move a locked piece to another row. */
export function seal(text, about) {
  if (text === '' || text === null || text === undefined) return '';
  const { id, key } = ring[0];
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', derive(key, 'fields'), iv).setAAD(Buffer.from(about));
  const body = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `s1:${id}:${Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url')}`;
}
export const isSealed = (value) => /^s1:[0-9a-f]{8}:[\w-]+$/.test(String(value));
export function open(value, about) {
  if (!value) return '';
  const [, id, body] = /^s1:([0-9a-f]{8}):([\w-]+)$/.exec(String(value)) || [];
  if (!id) throw new Error(`Not locked: ${about}`);
  const bytes = Buffer.from(body, 'base64url');
  const d = createDecipheriv('aes-256-gcm', derive(keyOf(id), 'fields'), bytes.subarray(0, 12)).setAAD(Buffer.from(about)).setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([d.update(bytes.subarray(28)), d.final()]).toString('utf8');
}

/** To find the same person or message again without keeping who it was. `pepper` stays the same when the key changes. */
export const fingerprint = (pepper, ...parts) => `h1:${createHmac('sha256', pepper).update(parts.join('\n')).digest('base64url')}`;

const MAGIC = Buffer.from('TSB1');
/** A whole backup: TSB1, which key, 12 bytes that differ every time, what is locked, 16 bytes of seal. */
export function sealBackup() {
  const { id, key } = ring[0];
  const front = Buffer.concat([MAGIC, Buffer.from(id, 'hex'), randomBytes(12)]);
  const cipher = createCipheriv('aes-256-gcm', derive(key, 'backups'), front.subarray(8)).setAAD(front);
  return { front, cipher };
}
export function openBackup(front, seal16) {
  if (front.length !== 20 || !front.subarray(0, 4).equals(MAGIC)) throw new Error('This is no backup of the chatbot.');
  return createDecipheriv('aes-256-gcm', derive(keyOf(front.toString('hex', 4, 8)), 'backups'), front.subarray(8)).setAAD(front).setAuthTag(seal16);
}
