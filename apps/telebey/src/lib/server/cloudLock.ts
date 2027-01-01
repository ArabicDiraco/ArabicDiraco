import { randomBytes } from 'node:crypto';
import { keyFor, lockBytes, newestKey, unlockBytes } from './vault';

/**
 * How a file of Cloud is locked. Every file has a key of its own. That key is in the first bytes of the file, locked with one from
 * the keyring, so a stolen disk or storage account shows nothing. The rest is in pieces, so a film can start halfway.
 *
 *   TBC1 | which key of the keyring | nonce, seal, and locked: the key of this file and how long it is     (76 bytes)
 *   for every 64 KB: nonce | seal | locked bytes
 *
 * The front only opens for the name it was made for, and a piece only opens in its own place. So nobody gets to see a file that
 * was changed, swapped with another one, or cut short.
 */

const MAGIC = Buffer.from('TBC1');
export const PIECE = 64 * 1024;
/** The nonce and the seal of a piece. */
const EXTRA = 28;
export const FRONT = MAGIC.length + 4 + EXTRA + 40;

export interface Front {
  key: Buffer;
  size: number;
  /** Which key of the keyring opens it. */
  ring: string;
}

export const newFileKey = (): Buffer => randomBytes(32);
/** What the lock is made for. A file keeps that when it is done coming in and gets its place. */
export const lockName = (name: string): string => name.split('.')[0] + (name.endsWith('.thumb') ? '.thumb' : '');

/** `size` is 0 as long as the file is still coming in. */
export function makeFront(name: string, key: Buffer, size: number): Buffer {
  const ring = newestKey();
  const inside = Buffer.alloc(40);
  key.copy(inside);
  inside.writeBigUInt64BE(BigInt(size), 32);
  return Buffer.concat([MAGIC, Buffer.from(ring, 'hex'), lockBytes(keyFor('cloud files', ring), inside, `cloud file ${name}`)]);
}

/** Null for a file from before the lock. Throws when it was changed, or when it belongs to another name. */
export function readFront(name: string, start: Buffer): Front | null {
  if (!start.subarray(0, MAGIC.length).equals(MAGIC)) return null;
  const ring = start.toString('hex', 4, 8);
  const inside = unlockBytes(keyFor('cloud files', ring), start.subarray(8, FRONT), `cloud file ${name}`);
  return { key: inside.subarray(0, 32), size: Number(inside.readBigUInt64BE(32)), ring };
}

/** Where piece `n` begins. */
export const placeOf = (n: number): number => FRONT + n * (PIECE + EXTRA);
/** How long the whole thing is on the disk. */
export const lockedSize = (size: number): number => FRONT + size + Math.ceil(size / PIECE) * EXTRA;

export const openPiece = (key: Buffer, n: number, locked: Buffer): Buffer => unlockBytes(key, locked, String(n));
/** `plain` begins where piece `n` begins. */
export function lockPieces(key: Buffer, n: number, plain: Buffer): Buffer {
  const pieces: Buffer[] = [];
  for (let at = 0; at < plain.length; at += PIECE) pieces.push(lockBytes(key, plain.subarray(at, at + PIECE), String(n++)));
  return Buffer.concat(pieces);
}
export function lockWhole(name: string, plain: Buffer): Buffer {
  const key = newFileKey();
  return Buffer.concat([makeFront(name, key, plain.length), lockPieces(key, 0, plain)]);
}

/** Opens the pieces one by one while they come in, from piece `n` on. */
export async function* openPieces(key: Buffer, n: number, locked: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
  let have: Buffer[] = [];
  let length = 0;
  for await (const part of locked) {
    have.push(part);
    length += part.length;
    if (length < PIECE + EXTRA) continue;
    let all = have.length === 1 ? part : Buffer.concat(have);
    for (; all.length >= PIECE + EXTRA; all = all.subarray(PIECE + EXTRA)) yield openPiece(key, n++, all.subarray(0, PIECE + EXTRA));
    have = all.length ? [all] : [];
    length = all.length;
  }
  if (length) yield openPiece(key, n, Buffer.concat(have));
}
