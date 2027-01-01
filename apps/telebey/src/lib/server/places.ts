import { chmodSync, closeSync, mkdirSync, openSync, readSync } from 'node:fs';
import { resolve } from 'node:path';

/** Where everything is that the site saves. A backup takes all of it. */

const setting = (name: string) => process.env[name]?.trim() ?? '';

let made = '';
/** Other accounts on the machine have no business in here, nor in anything the server writes from now on. */
export function dataDir(): string {
  const dir = resolve(process.cwd(), '.data');
  if (made === dir) return dir;
  try { process.umask(0o077); } catch { /* not in a worker */ }
  mkdirSync(dir, { recursive: true });
  try { chmodSync(dir, 0o700); } catch { /* a volume that belongs to somebody else */ }
  made = dir;
  return dir;
}

export const dbUrl = (): string => setting('TELEBEY_DATABASE_URL') || `file:${resolve(dataDir(), 'telebey.db')}`;

/** The file of the database, or null when it is on another server. */
export function dbFile(): string | null {
  const found = /^file:(?:\/\/(?=\/))?([^?]+)/.exec(dbUrl());
  return found ? resolve(decodeURIComponent(found[1])) : null;
}

/** A database that isn't locked starts with these words. */
export function isPlainDb(path: string): boolean {
  const file = openSync(path, 'r');
  try {
    const head = Buffer.alloc(15);
    return readSync(file, head, 0, 15, 0) === 15 && head.toString('latin1') === 'SQLite format 3';
  } finally {
    closeSync(file);
  }
}

/** Pictures and videos that Admin put on the site. */
export const uploadsDir = (): string => resolve(setting('TELEBEY_UPLOAD_DIR') || resolve(dataDir(), 'uploads'));
/** The files of Telebey Cloud. */
export const cloudDir = (): string => resolve(setting('TELEBEY_CLOUD_DIR') || resolve(dataDir(), 'cloud'));
