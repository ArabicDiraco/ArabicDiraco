import { createClient, type Client } from '@libsql/client';
import { constants, copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { dbFile, dbUrl, isPlainDb } from './places';
import { keyFor, keyIds, newestKey } from './vault';

/**
 * The one database. On our own disk the whole file is locked with a key from the vault. One from before that is locked the
 * first time it opens. With TELEBEY_DATABASE_URL on another server, that server takes care of its own disk.
 */

const lockWith = (id?: string): string => keyFor('database', id).toString('hex');
const at = (file: string, encryptionKey?: string): Client => createClient({ url: `file:${file}`, encryptionKey });
const SIDE_FILES = ['', '-journal', '-wal', '-shm'];

/** The database behind one key, or null when that key doesn't fit. */
async function tryKey(file: string, key: string): Promise<Client | null> {
  const client = at(file, key);
  try {
    await client.execute('SELECT COUNT(*) FROM sqlite_master');
    return client;
  } catch (err) {
    client.close();
    if ((err as { code?: string }).code === 'SQLITE_NOTADB') return null;
    throw err;
  }
}

/**
 * Puts another lock on it. That happens to a copy, which takes the place of the file in one step once it is checked. Doing it to
 * the file itself can ruin everything when the power goes out halfway.
 */
async function relock(file: string, from: string | undefined, key: string): Promise<void> {
  const next = `${file}.next`;
  const now = at(file, from);
  try {
    await now.execute('PRAGMA journal_mode = DELETE');
    // Nobody writes in it while it is copied.
    const hold = await now.transaction('write');
    try {
      copyFileSync(file, next);
      const copy = at(next, from);
      try {
        await copy.execute(`PRAGMA rekey = '${key}'`);
      } finally {
        copy.close();
      }
      const locked = await tryKey(next, key);
      if (!locked || isPlainDb(next)) throw new Error('The database could not be locked.');
      const [state] = (await locked.execute('PRAGMA integrity_check')).rows;
      locked.close();
      if (state?.integrity_check !== 'ok') throw new Error('The database could not be locked, because it is damaged.');
      renameSync(next, file);
    } finally {
      hold.close();
    }
  } finally {
    now.close();
  }
}

/** The key of the keyring that it opened with. */
let lockedWith = '';

async function open(): Promise<Client> {
  const file = dbFile();
  if (!file) return createClient({ url: dbUrl(), authToken: process.env.TELEBEY_DATABASE_AUTH_TOKEN?.trim() || undefined });

  mkdirSync(dirname(file), { recursive: true });
  // From a time that locking was cut off halfway.
  for (const end of SIDE_FILES) rmSync(`${file}.next${end}`, { force: true });

  const key = lockWith();
  if (existsSync(file) && isPlainDb(file)) {
    await relock(file, undefined, key);
    console.info('[vault] The database is locked now.');
  }
  let client = await tryKey(file, key);
  // From before the newest key was made.
  for (const id of client ? [] : keyIds().slice(1)) {
    const older = await tryKey(file, lockWith(id));
    if (!older) continue;
    older.close();
    await relock(file, lockWith(id), key);
    client = await tryKey(file, key);
    break;
  }
  if (!client) throw new Error(`${file} was locked with another key, or it is damaged.`);
  lockedWith = newestKey();
  await client.execute('PRAGMA busy_timeout = 5000');
  // `synchronous` stays FULL, as SQLite has it. Without WAL, NORMAL can damage the file when the power goes at the wrong moment.
  await client.execute('PRAGMA temp_store = MEMORY');
  await client.execute('PRAGMA cache_size = -16000');
  return client;
}

let opening: Promise<Client> | null = null;
export const openDb = (): Promise<Client> => (opening ??= open().catch((err) => {
  opening = null;
  throw err;
}));

/** Copies the file the way it is at one moment, and says which key of the keyring opens the copy. */
export async function copyDb(to: string): Promise<string> {
  await openDb();
  const file = dbFile();
  if (!file) throw new Error('The database is on another server, so that server has to make its backups.');
  const own = at(file, lockWith(lockedWith));
  try {
    await own.execute('PRAGMA busy_timeout = 5000');
    // Nobody writes in it while it is copied. On a disk that can share blocks, the copy takes no time and no space.
    const hold = await own.transaction('write');
    try { copyFileSync(file, to, constants.COPYFILE_FICLONE); } finally { hold.close(); }
  } finally {
    own.close();
  }
  return lockedWith;
}

/** Columns that a table got after its first version. */
export async function addColumns(client: Client, table: string, columns: Record<string, string>): Promise<void> {
  const have = new Set((await client.execute(`PRAGMA table_info(${table})`)).rows.map((r) => String(r.name)));
  for (const [name, type] of Object.entries(columns)) {
    if (!have.has(name)) await client.execute(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
  }
}
