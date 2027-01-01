import { scrypt, timingSafeEqual } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

/** Passwords customers put on a link or a page for files. Argon2id takes so much memory that guessing them from a copy of the database is slow and expensive. */
const ARGON2ID = 2;
/** What OWASP asks for at least: 19 MB, twice over. */
const COST = { algorithm: ARGON2ID, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

const plain = (password: string): string => password.normalize('NFC').slice(0, 200);
export const hashPassword = (password: string): Promise<string> => hash(plain(password), COST);

/** How Telebey kept them until December 2026: a salt and what scrypt makes of it. */
const OLD = /^([0-9a-f]{32}):([0-9a-f]{64})$/;
export const isOldHash = (stored: string): boolean => OLD.test(stored);

export async function isPassword(password: string, stored: string): Promise<boolean> {
  if (!password || !stored) return false;
  const [, salt, hex] = OLD.exec(stored) ?? [];
  if (!salt) return verify(stored, plain(password)).catch(() => false);
  const key = await new Promise<Buffer>((done, fail) => scrypt(plain(password), salt, 32, (err, made) => (err ? fail(err) : done(made))));
  return timingSafeEqual(key, Buffer.from(hex, 'hex'));
}
