import { createCipheriv, createDecipheriv, createHmac, createPrivateKey, createPublicKey, hkdfSync, randomBytes, type KeyObject } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dataDir, dbFile, isPlainDb } from './places';

/**
 * The keys. Everything that is stored is locked: the database, secret fields and the files of Cloud. The keys for that are in
 * `.data/keyring`, and the keyring itself is locked with DATA_KEY (or the file that DATA_KEY_FILE names). That one belongs outside the
 * data folder, so a stolen disk or a copy of the folder is worth nothing. Without DATA_KEY the server makes a key next to the
 * data. That is enough to try things out, and Admin > Go Live says that it has to change.
 *
 * A new DATA_KEY: put the old one in DATA_KEY_OLD and restart. Only the keyring is locked again, not all the data.
 */

const setting = (name: string) => process.env[name]?.trim() ?? '';

const ringFile = () => resolve(dataDir(), 'keyring');
const besideFile = () => resolve(dataDir(), 'data.key');

/** Written next to it first, so a crash never leaves half a file. */
function writeWhole(path: string, text: string): void {
  writeFileSync(`${path}.new`, text, { mode: 0o600, flush: true });
  renameSync(`${path}.new`, path);
}

function parseKey(text: string, from: string): Buffer {
  const key = /^[0-9a-f]{64}$/i.test(text) ? Buffer.from(text, 'hex') : Buffer.from(text, 'base64');
  if (key.length !== 32) throw new Error(`${from} has to be 32 random bytes. Make one with: openssl rand -base64 32`);
  return key;
}

function givenKey(): Buffer | null {
  const file = setting('DATA_KEY_FILE');
  const text = setting('DATA_KEY') || (file ? readFileSync(file, 'utf8').trim() : '');
  return text ? parseKey(text, setting('DATA_KEY') ? 'DATA_KEY' : 'DATA_KEY_FILE') : null;
}

/** AES-256-GCM: a nonce, a seal and the locked bytes. `about` has to be the same to open it again. */
export const lockBytes = (key: Buffer, plain: Buffer, about: string): Buffer => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(about));
  const body = cipher.update(plain);
  cipher.final();
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
};

/** What is there isn't what was locked. */
export class Broken extends Error {}

/** Throws when the key is wrong, or when somebody changed what is in it. */
export const unlockBytes = (key: Buffer, locked: Buffer, about: string): Buffer => {
  const cipher = createDecipheriv('aes-256-gcm', key, locked.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(about)).setAuthTag(locked.subarray(12, 28));
  const plain = cipher.update(locked.subarray(28));
  try {
    cipher.final();
  } catch {
    throw new Broken('It doesn’t open: it was changed, or it was locked with another key.');
  }
  return plain;
};

interface Ring { keys: Map<string, Buffer>; newest: string; beside: boolean }
let ring: Ring | null = null;

function saveRing(keys: Map<string, Buffer>, wrap: Buffer): void {
  const list = [...keys].map(([id, key]) => ({ id, key: lockBytes(wrap, key, `keyring ${id}`).toString('base64url') }));
  writeWhole(ringFile(), `${JSON.stringify({ v: 1, keys: list })}\n`);
}

function openRing(): Ring {
  if (ring) return ring;
  const beside = existsSync(besideFile()) ? parseKey(readFileSync(besideFile(), 'utf8').trim(), besideFile()) : null;
  let wrap = givenKey() ?? beside;

  if (!existsSync(ringFile())) {
    // Making new keys while there is locked data would hide that the old ones are gone.
    const db = dbFile();
    if (db && existsSync(db) && statSync(db).size > 0 && !isPlainDb(db)) {
      throw new Error(`${ringFile()} is missing, and without it the database can’t be opened. Put it back from a backup.`);
    }
    if (!wrap) writeWhole(besideFile(), `${(wrap = randomBytes(32)).toString('base64')}\n`);
    const id = randomBytes(4).toString('hex');
    const keys = new Map([[id, randomBytes(32)]]);
    saveRing(keys, wrap);
    return (ring = { keys, newest: id, beside: !givenKey() });
  }

  const { keys: list } = JSON.parse(readFileSync(ringFile(), 'utf8')) as { keys: { id: string; key: string }[] };
  const old = setting('DATA_KEY_OLD').split(/[\s,]+/).filter(Boolean).map((k) => parseKey(k, 'DATA_KEY_OLD'));
  for (const key of [wrap, ...old, beside]) {
    const keys = key && openedWith(list, key);
    if (!keys) continue;
    if (wrap && key !== wrap) saveRing(keys, wrap);
    // Once another key locks the keyring, the one next to the data has done its work.
    if (givenKey() && beside) rmSync(besideFile(), { force: true });
    return (ring = { keys, newest: list[list.length - 1].id, beside: !givenKey() });
  }
  throw new Error(`DATA_KEY doesn’t open ${ringFile()}. Is it the right one? When you changed it, put the old one in DATA_KEY_OLD once.`);
}

function openedWith(list: { id: string; key: string }[], key: Buffer): Map<string, Buffer> | null {
  if (!list.length) return null;
  try {
    return new Map(list.map((k) => [k.id, unlockBytes(key, Buffer.from(k.key, 'base64url'), `keyring ${k.id}`)] as const));
  } catch {
    return null;
  }
}

/** Whether the key to everything is next to it, where a burglar would find both. */
export const keyIsBeside = (): boolean => openRing().beside;

/** For a backup, which is locked with a key of its own. */
export const ringForBackup = (): { id: string; key: string }[] => [...openRing().keys].map(([id, key]) => ({ id, key: key.toString('base64') }));
/** Uses the keyring out of a backup, for as long as this process runs. */
export function takeRing(list: { id: string; key: string }[]): void {
  derived.clear();
  ring = { keys: new Map(list.map((k) => [k.id, Buffer.from(k.key, 'base64')])), newest: list[list.length - 1].id, beside: false };
}
export const hasRing = (): boolean => existsSync(ringFile());
/** Puts that keyring on the disk, locked with this server's own DATA_KEY. */
export function keepRing(): void {
  if (hasRing()) throw new Error(`${ringFile()} is there already.`);
  let wrap = givenKey();
  if (!wrap) writeWhole(besideFile(), `${(wrap = randomBytes(32)).toString('base64')}\n`);
  saveRing(openRing().keys, wrap);
}

const derived = new Map<string, Buffer>();
/** A key for one purpose. Somebody who gets hold of one can't work out the others. */
export function keyFor(purpose: string, id = openRing().newest): Buffer {
  const found = derived.get(`${id} ${purpose}`);
  if (found) return found;
  const master = openRing().keys.get(id);
  if (!master) throw new Error('The key for this isn’t in the keyring any more.');
  const key = Buffer.from(hkdfSync('sha256', master, 'telebey', purpose, 32));
  derived.set(`${id} ${purpose}`, key);
  return key;
}
export const newestKey = (): string => openRing().newest;
/** What only has to be recognised, such as the seals of the log and the marks of codes, keeps the first key. Those can't be made again. */
const firstKey = (): string => openRing().keys.keys().next().value!;
export const markKey = (purpose: string): Buffer => keyFor(purpose, firstKey());
/** Signs what leaves the server, such as a backup. With the public part anybody can check that it came from here. */
export const signingKey = (purpose: string): KeyObject => createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), markKey(purpose)]), format: 'der', type: 'pkcs8' });
export const publicPart = (key: KeyObject): string => createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64url');
/** Every key in the ring, the newest first. */
export const keyIds = (): string[] => [...openRing().keys.keys()].reverse();

/**
 * A new key for everything that is locked from now on. What is locked already gets it too: files and fields in the background, the
 * database at the next start. The old ones stay in the ring, because backups and marks from before still need them.
 */
export function addRingKey(): string {
  const { keys } = openRing();
  const wrap = givenKey() ?? parseKey(readFileSync(besideFile(), 'utf8').trim(), besideFile());
  const id = randomBytes(4).toString('hex');
  const next = new Map([...keys, [id, randomBytes(32)] as const]);
  saveRing(next, wrap);
  ring = { keys: next, newest: id, beside: !givenKey() };
  return id;
}

const SEALED = /^tb1:([0-9a-f]{8}):([\w-]+)$/;
export const isSealed = (value: string): boolean => SEALED.test(value);

/**
 * Locks one value, such as the secret key of a SIM. `about` says whose it is: the value only opens for the same one, so nobody
 * can swap two of them in the database.
 */
export function seal(purpose: string, text: string, about: string): string {
  if (!text || isSealed(text)) return text;
  const id = newestKey();
  return `tb1:${id}:${lockBytes(keyFor(purpose, id), Buffer.from(text, 'utf8'), `${purpose} ${about}`).toString('base64url')}`;
}

/** What was in it. Values from before the lock come back as they are. */
export function unseal(purpose: string, value: string, about: string): string {
  const found = SEALED.exec(value);
  if (!found) return value;
  return unlockBytes(keyFor(purpose, found[1]), Buffer.from(found[2], 'base64url'), `${purpose} ${about}`).toString('utf8');
}

/** The same value under the newest key. Null when it already is. */
export function sealAgain(purpose: string, value: string, about: string): string | null {
  return !value || value.startsWith(`tb1:${newestKey()}:`) ? null : seal(purpose, unseal(purpose, value, about), about);
}

/** The same text always gives the same answer, and without the key nobody can work it out or go back. */
export const fingerprint = (purpose: string, text: string): string => createHmac('sha256', markKey(purpose)).update(text).digest('base64url');
