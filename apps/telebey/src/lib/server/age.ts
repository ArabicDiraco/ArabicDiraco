import { createCipheriv, createDecipheriv, createHmac, createPrivateKey, createPublicKey, diffieHellman, hkdfSync, randomBytes, timingSafeEqual, type KeyObject } from 'node:crypto';

/**
 * The file format of `age` (https://age-encryption.org/v1), so a backup also opens with that program and doesn't need ours. A file
 * is locked for a public key, `age1…`. Only the secret key that goes with it, `AGE-SECRET-KEY-1…`, opens it again. So the server
 * can make backups that it can't read itself.
 */

const NAME = 'age-encryption.org/v1';
const PIECE = 64 * 1024;
const SEAL = 16;
const ALPHABET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

// ─── Keys, written in Bech32 ────────────────────────────────────────────────

function checksum(values: number[]): number {
  let sum = 1;
  for (const v of values) {
    const top = sum >>> 25;
    sum = ((sum & 0x1ffffff) << 5) ^ v;
    [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => { if ((top >>> i) & 1) sum ^= g; });
  }
  return sum;
}
const spread = (prefix: string): number[] => [...[...prefix].map((c) => c.charCodeAt(0) >> 5), 0, ...[...prefix].map((c) => c.charCodeAt(0) & 31)];
function regroup(data: Iterable<number>, from: number, to: number, pad: boolean): number[] | null {
  const out: number[] = [];
  let have = 0;
  let bits = 0;
  for (const v of data) {
    have = (have << from) | v;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((have >>> bits) & ((1 << to) - 1));
    }
    have &= (1 << bits) - 1;
  }
  if (pad) { if (bits) out.push((have << (to - bits)) & ((1 << to) - 1)); }
  else if (bits >= from || have) return null;
  return out;
}
function write(prefix: string, key: Buffer): string {
  const words = regroup(key, 8, 5, true)!;
  const sum = checksum([...spread(prefix), ...words, 0, 0, 0, 0, 0, 0]) ^ 1;
  return `${prefix}1${[...words, ...[5, 4, 3, 2, 1, 0].map((i) => (sum >>> (5 * i)) & 31)].map((w) => ALPHABET[w]).join('')}`;
}
function read(prefix: string, text: string): Buffer | null {
  if (text !== text.toLowerCase() && text !== text.toUpperCase()) return null;
  const small = text.toLowerCase();
  if (!small.startsWith(`${prefix}1`)) return null;
  const words = [...small.slice(prefix.length + 1)].map((c) => ALPHABET.indexOf(c));
  if (words.length < 6 || words.includes(-1) || checksum([...spread(prefix), ...words]) !== 1) return null;
  const key = regroup(words.slice(0, -6), 5, 8, false);
  return key?.length === 32 ? Buffer.from(key) : null;
}

const secretObject = (raw: Buffer): KeyObject => createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), raw]), format: 'der', type: 'pkcs8' });
const publicObject = (raw: Buffer): KeyObject => createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b656e032100', 'hex'), raw]), format: 'der', type: 'spki' });
const publicOf = (secret: Buffer): Buffer => createPublicKey(secretObject(secret)).export({ format: 'der', type: 'spki' }).subarray(-32);
const shared = (secret: Buffer, other: Buffer): Buffer => diffieHellman({ privateKey: secretObject(secret), publicKey: publicObject(other) });

/** The public key in `age1…`, or null when it isn't one. */
export const readRecipient = (text: string): Buffer | null => read('age', text.trim());
/** Every secret key in a key file. Lines with # are remarks. */
export function readIdentities(text: string): Buffer[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const key = read('age-secret-key-', l);
    if (!key) throw new Error('This isn’t a key of a backup. It starts with AGE-SECRET-KEY-1.');
    return key;
  });
}
export const recipientOf = (secret: Buffer): string => write('age', publicOf(secret));
export function newIdentity(): { secret: string; recipient: string } {
  const raw = randomBytes(32);
  return { secret: write('age-secret-key-', raw).toUpperCase(), recipient: recipientOf(raw) };
}

// ─── The file ───────────────────────────────────────────────────────────────

const hkdf = (key: Buffer, salt: Buffer | string, info: string): Buffer => Buffer.from(hkdfSync('sha256', key, salt, info, 32));
const base64 = (b: Buffer): string => b.toString('base64').replace(/=+$/, '');
/** Null when it could have been written in a shorter or cleaner way. */
const exact = (text: string): Buffer | null => {
  const b = Buffer.from(text, 'base64');
  return base64(b) === text ? b : null;
};
const seal = (key: Buffer, nonce: Buffer, plain: Buffer): Buffer => {
  const c = createCipheriv('chacha20-poly1305', key, nonce, { authTagLength: SEAL });
  const body = c.update(plain);
  c.final();
  return Buffer.concat([body, c.getAuthTag()]);
};
/** Null when the key is another one or something was changed. */
const open = (key: Buffer, nonce: Buffer, locked: Buffer): Buffer | null => {
  const c = createDecipheriv('chacha20-poly1305', key, nonce, { authTagLength: SEAL }).setAuthTag(locked.subarray(-SEAL));
  const plain = c.update(locked.subarray(0, -SEAL));
  try { c.final(); } catch { return null; }
  return plain;
};
const ZERO = Buffer.alloc(12);
/** Which piece it is, and whether it is the last one. So nobody can swap pieces or leave some out. */
function place(n: number, last: boolean): Buffer {
  const nonce = Buffer.alloc(12);
  nonce.writeBigUInt64BE(BigInt(n), 3);
  nonce[11] = last ? 1 : 0;
  return nonce;
}
const wrapKey = (secret: Buffer, share: Buffer, to: Buffer): Buffer => hkdf(secret, Buffer.concat([share, to]), `${NAME}/X25519`);

/** Cuts what comes in into pieces of `size`. The last one can be shorter, and is only empty when nothing came in at all. */
async function* cut(from: AsyncIterable<Buffer>, size: number): AsyncGenerator<{ piece: Buffer; last: boolean }> {
  let have: Buffer[] = [];
  let length = 0;
  for await (const part of from) {
    if (!part.length) continue;
    have.push(part);
    length += part.length;
    if (length <= size) continue;
    let all = have.length === 1 ? part : Buffer.concat(have);
    for (; all.length > size; all = all.subarray(size)) yield { piece: all.subarray(0, size), last: false };
    have = [all];
    length = all.length;
  }
  yield { piece: Buffer.concat(have), last: true };
}

export async function* lockAge(recipients: Buffer[], plain: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
  if (!recipients.length) throw new Error('There is no key to lock this for.');
  const fileKey = randomBytes(16);
  let head = `${NAME}\n`;
  for (const to of recipients) {
    const secret = randomBytes(32);
    const share = publicOf(secret);
    head += `-> X25519 ${base64(share)}\n${base64(seal(wrapKey(shared(secret, to), share, to), ZERO, fileKey))}\n`;
  }
  head += '---';
  yield Buffer.from(`${head} ${base64(createHmac('sha256', hkdf(fileKey, '', 'header')).update(head).digest())}\n`);
  const salt = randomBytes(16);
  yield salt;
  const key = hkdf(fileKey, salt, 'payload');
  let n = 0;
  for await (const { piece, last } of cut(plain, PIECE)) yield seal(key, place(n++, last), piece);
}

export class WrongKey extends Error {}

/** Opens it with one of the secret keys. Throws when none fits, or when anything in it was changed or left out. */
export async function* openAge(secrets: Buffer[], locked: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
  const from = locked[Symbol.asyncIterator]();
  let have = Buffer.alloc(0);
  const more = async (): Promise<boolean> => {
    const { done, value } = await from.next();
    if (!done) have = Buffer.concat([have, value]);
    return !done;
  };
  /** One line of the head. */
  const line = async (): Promise<string> => {
    for (;;) {
      const end = have.indexOf(10);
      if (end >= 0) {
        const text = have.toString('latin1', 0, end);
        have = have.subarray(end + 1);
        return text;
      }
      if (have.length > PIECE || !(await more())) throw new Error('This isn’t a backup.');
    }
  };
  const strange = () => new Error('This isn’t a backup.');
  if ((await line()) !== NAME) throw strange();
  let head = `${NAME}\n`;
  let fileKey: Buffer | null = null;
  let next = await line();
  for (; !next.startsWith('---'); next = await line()) {
    if (!/^->( [!-~]+)+$/.test(next)) throw strange();
    const [, kind, share64, ...others] = next.split(' ');
    head += `${next}\n`;
    let body = '';
    // What belongs to one key ends with a line that is shorter than 64.
    for (let part = ' '.repeat(64); part.length === 64; ) {
      part = await line();
      if (part.length > 64) throw strange();
      head += `${part}\n`;
      body += part;
    }
    const wrapped = exact(body);
    if (!wrapped) throw strange();
    if (kind !== 'X25519') continue;
    const share = exact(share64 ?? '');
    if (others.length || share?.length !== 32 || wrapped.length !== 32) throw strange();
    for (const secret of secrets) fileKey ??= open(wrapKey(shared(secret, share), share, publicOf(secret)), ZERO, wrapped);
  }
  if (!fileKey) throw new WrongKey('This key doesn’t open the backup. It was made for another one.');
  const right = createHmac('sha256', hkdf(fileKey, '', 'header')).update(`${head}---`).digest();
  const given = next.startsWith('--- ') ? exact(next.slice(4)) : null;
  if (given?.length !== right.length || !timingSafeEqual(given, right)) throw new Error('Somebody changed the start of this backup.');

  while (have.length < 16) if (!(await more())) throw new Error('This backup was cut short.');
  const key = hkdf(fileKey, have.subarray(0, 16), 'payload');
  const rest = have.subarray(16);
  async function* body() {
    yield rest;
    for (;;) {
      const { done, value } = await from.next();
      if (done) return;
      yield value;
    }
  }
  let n = 0;
  for await (const { piece, last } of cut(body(), PIECE + SEAL)) {
    const plain = piece.length >= SEAL ? open(key, place(n, last), piece) : null;
    if (!plain || (last && n > 0 && !plain.length)) throw new Error('This backup was changed or cut short.');
    n++;
    yield plain;
  }
}
