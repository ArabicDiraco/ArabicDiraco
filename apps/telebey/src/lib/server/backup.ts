import { building } from '$app/environment';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, sign, type KeyObject } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, rmSync, statfsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createClient } from '@libsql/client';
import { loadGeoConfig } from '@arabicdiraco/geo-guard';
import { lockAge, newIdentity, readRecipient } from './age';
import { backupPlaces, fileBody, nameOf, signedText, snapshotsIn, timeOf, type BackupList, type Place, type Signature } from './backupPlace';
import { stillThere } from './cloudCare';
import { backupName, copyStored, thumbName } from './cloudStorage';
import { cloudDb } from './cloudTables';
import { copyDb, openDb } from './db';
import { dataDir, dbFile, uploadsDir } from './places';
import type { BigBody } from './s3';
import { note } from './securityLog';
import { tar } from './tar';
import { keyFor, publicPart, ringForBackup, seal, signingKey, unseal } from './vault';

/**
 * Backups, a few times a day and without anybody thinking of it. Each one is a single file that only the owner's secret key opens, so
 * whoever breaks into this server can't read them, and neither can the storage. In it: the database, the keyring and the country rules.
 * Files of customers never change, so they are kept once next to the backups, locked as they already are.
 *
 * A backup only counts once the program that puts backups back has opened it and found everything in it. For that it is also locked for
 * a key that exists for as long as the check takes.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const number = (name: string, otherwise: number, least: number) => Math.max(least, Number(process.env[name]?.trim() || otherwise) || otherwise);
const every = () => number('BACKUP_HOURS', 6, 1) * HOUR;
export const keepDays = () => number('BACKUP_KEEP_DAYS', 30, 2);
/** Only for storage with Object Lock: how long nobody can remove a backup, whatever keys they have. */
const lockDays = () => Math.min(number('BACKUP_LOCK_DAYS', 0, 0), keepDays());

let running: Promise<boolean> | null = null;

let ready: Promise<unknown> | null = null;
async function db() {
  const client = await openDb();
  await (ready ??= client.batch(
    [
      'CREATE TABLE IF NOT EXISTS telebey_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      `CREATE TABLE IF NOT EXISTS telebey_backups (
        name TEXT PRIMARY KEY, started_at TEXT NOT NULL, ended_at TEXT, state TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, objects INTEGER NOT NULL DEFAULT 0,
        added INTEGER NOT NULL DEFAULT 0, places TEXT NOT NULL DEFAULT '[]', why TEXT NOT NULL DEFAULT ''
      )`,
      // Which copies of files are in which place, and the last backup that needs them. `file` is empty once a copy won't do any more.
      `CREATE TABLE IF NOT EXISTS telebey_backup_objects (
        place TEXT NOT NULL, name TEXT NOT NULL, file TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, last_in TEXT NOT NULL, held_until TEXT,
        PRIMARY KEY (place, name)
      )`
    ],
    'write'
  ).catch((err) => { ready = null; throw err; }));
  return client;
}

// ─── Keys ───────────────────────────────────────────────────────────────────

const KEY = 'backup_key';
/** The public keys that backups are locked for: BACKUP_KEY, or else the one that was made in Admin. */
export async function backupKeys(): Promise<{ keys: string[]; from: 'server' | 'admin' } | null> {
  const given = process.env.BACKUP_KEY?.trim();
  if (given) return { keys: given.split(/[\s,]+/), from: 'server' };
  const [row] = (await (await db()).execute({ sql: 'SELECT value FROM telebey_meta WHERE key = ?', args: [KEY] })).rows;
  // Locked, so somebody who can only change the database can't put their own key here.
  return row ? { keys: [unseal('backup key', String(row.value), KEY)], from: 'admin' } : null;
}
export async function setBackupKey(key: string): Promise<void> {
  if (!readRecipient(key)) throw new Error('That isn’t the public part of a key. It starts with age1.');
  if (process.env.BACKUP_KEY?.trim()) throw new Error('The key is set on the server, with BACKUP_KEY.');
  await (await db()).batch(
    [
      { sql: 'INSERT INTO telebey_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', args: [KEY, seal('backup key', key.trim(), KEY)] },
      // These are locked for the old key.
      "UPDATE telebey_backup_objects SET file = '' WHERE file LIKE 'uploads/%'"
    ],
    'write'
  );
  await note('backup.key', { target: key.trim() });
  await backUpAgain();
}
/** After a change that backups have to know about. One that is being made right now doesn't have it yet. */
export async function backUpAgain(): Promise<void> {
  if (backupPlaces().length && (await backupKeys())) void (running ?? Promise.resolve()).then(backUp).catch((err) => console.error('[backup]', err));
}

/** Signs the backups, so one that somebody else made for the same public key doesn't pass for ours. */
const signer = (): KeyObject => signingKey('backup signatures');
export const signedBy = (): string => publicPart(signer());

// ─── One backup ─────────────────────────────────────────────────────────────

const workDir = () => resolve(dataDir(), 'backup-work');
const inWork = (name: string) => resolve(workDir(), name);
const save = (path: string, bytes: AsyncIterable<Buffer>) => pipeline(bytes, createWriteStream(path, { mode: 0o600 }));

interface Wanted {
  file: string;
  /** What comes after the name of a copy. */
  end: string;
  /** False when the file is missing or damaged. */
  copy: (to: string) => Promise<boolean>;
  still: () => Promise<boolean>;
}

/** Every file that belongs to this state of the database. */
async function* filesFor(copy: string, ring: string, keys: Buffer[]): AsyncGenerator<Wanted> {
  const client = createClient({ url: `file:${copy}`, encryptionKey: keyFor('database', ring).toString('hex') });
  try {
    for (let last = ''; ; ) {
      const { rows } = await client.execute({
        sql: `SELECT * FROM (
          SELECT owner_id, storage_name AS name, thumb_bytes AS thumb FROM telebey_cloud_files UNION ALL SELECT owner_id, storage_name, 0 FROM telebey_cloud_file_versions
        ) WHERE name > ? ORDER BY name LIMIT 1000`,
        args: [last]
      });
      if (!rows.length) break;
      for (const r of rows) {
        const [owner, name] = [String(r.owner_id), String(r.name)];
        for (const one of Number(r.thumb) ? [name, thumbName(name)] : [name]) {
          yield { file: backupName(owner, one), end: '', copy: (to) => copyStored(owner, one, to), still: () => stillThere(name) };
        }
      }
      last = String(rows[rows.length - 1].name);
    }
  } finally {
    client.close();
  }
  if (!existsSync(uploadsDir())) return;
  // Pictures for the site itself aren't locked on our disk.
  for (const f of readdirSync(uploadsDir())) {
    if (!/^[0-9a-f]{24}\.\w+$/.test(f)) continue;
    const path = resolve(uploadsDir(), f);
    yield { file: `uploads/${f}`, end: '.age', copy: async (to) => { await save(to, lockAge(keys, createReadStream(path))); return true; }, still: async () => existsSync(path) };
  }
}

/** Brings every file that isn't in `place` yet, and tells what is there now. */
async function keepObjects(place: Place, name: string, wanted: AsyncIterable<Wanted>): Promise<{ list: BackupList['objects']; absent: string[]; added: number; missing: number }> {
  const client = await db();
  const there = await place.list('objects/');
  const { rows } = await client.execute({ sql: 'SELECT * FROM telebey_backup_objects WHERE place = ?', args: [place.name] });
  const known = new Map(rows.map((r) => [String(r.name), r]));
  // Files from before this database, because it came out of an older backup itself. They count from now on, so older backups stay whole.
  const strange = [...there.keys()].map((n) => n.slice('objects/'.length)).filter((n) => !known.has(n));
  for (let i = 0; i < strange.length; i += 5000) {
    await client.execute({
      sql: "INSERT OR IGNORE INTO telebey_backup_objects (place, name, file, size, sha256, last_in) SELECT ?, value, '', 0, '', ? FROM json_each(?)",
      args: [place.name, name, JSON.stringify(strange.slice(i, i + 5000))]
    });
  }
  const copies = new Map(rows.filter((r) => r.file && there.get(`objects/${r.name}`) === Number(r.size)).map((r) => [String(r.file), r]));

  const list: BackupList['objects'] = [];
  const absent: string[] = [];
  let added = 0;
  let missing = 0;
  for await (const { file, end, copy, still } of wanted) {
    const before = copies.get(file);
    if (before) {
      list.push([String(before.name), Number(before.size), String(before.sha256)]);
      continue;
    }
    const temp = inWork('object');
    if (!(await copy(temp).catch(async (err) => { if (await still()) throw err; return false; }))) {
      absent.push(file);
      // Somebody can delete a file while a backup is being made. That is no loss.
      if (await still()) missing++;
      continue;
    }
    const body = await fileBody(temp);
    const until = holdUntil(place);
    const object = `${file}~${randomBytes(4).toString('hex')}${end}`;
    await place.add(`objects/${object}`, body, until);
    added++;
    list.push([object, body.size, body.sha256]);
    await client.batch(
      [
        { sql: "UPDATE telebey_backup_objects SET file = '' WHERE place = ? AND file = ?", args: [place.name, file] },
        {
          sql: 'INSERT INTO telebey_backup_objects (place, name, file, size, sha256, last_in, held_until) VALUES (?, ?, ?, ?, ?, ?, ?)',
          args: [place.name, object, file, body.size, body.sha256, name, until?.toISOString() ?? null]
        }
      ],
      'write'
    );
  }
  for (let i = 0; i < list.length; i += 5000) {
    const names = JSON.stringify(list.slice(i, i + 5000).map(([n]) => n));
    await client.execute({ sql: 'UPDATE telebey_backup_objects SET last_in = ? WHERE place = ? AND name IN (SELECT value FROM json_each(?))', args: [name, place.name, names] });
  }
  return { list, absent, added, missing };
}
/** A week more than the backup itself, so not every file needs a new date every time. */
const holdUntil = (place: Place): Date | null => (place.kind === 'storage' && lockDays() ? new Date(Date.now() + (lockDays() + 7) * DAY) : null);

/** Files that this backup needs can't be removed before the backup itself can. */
async function holdObjects(place: Place, name: string): Promise<void> {
  const until = holdUntil(place);
  if (!until) return;
  const client = await db();
  const { rows } = await client.execute({
    sql: 'SELECT name FROM telebey_backup_objects WHERE place = ? AND last_in = ? AND (held_until IS NULL OR held_until < ?)',
    args: [place.name, name, new Date(Date.now() + lockDays() * DAY).toISOString()]
  });
  for (const r of rows) {
    await place.hold(`objects/${r.name}`, until);
    await client.execute({ sql: 'UPDATE telebey_backup_objects SET held_until = ? WHERE place = ? AND name = ?', args: [until.toISOString(), place.name, String(r.name)] });
  }
}

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

interface Result {
  place: string;
  ok: boolean;
  /** It was there, and then somebody else removed it. */
  gone?: boolean;
  why?: string;
  size?: number;
  objects?: number;
  added?: number;
  /** Files of customers that are in the database but not on the disk, or damaged there. */
  missing?: number;
  heldUntil?: string | null;
}

async function backUpTo(place: Place, name: string, copy: string, ring: string, keys: Buffer[]): Promise<Result> {
  const { list: objects, absent, added, missing } = await keepObjects(place, name, filesFor(copy, ring, keys));

  const once = newIdentity();
  const small = (data: unknown): BigBody => {
    const bytes = Buffer.from(JSON.stringify(data));
    return { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), stream: () => Readable.from([bytes]) };
  };
  const parts: [string, BigBody][] = [['keyring.json', small(ringForBackup())], ['geo-rules.json', small(loadGeoConfig())], ['telebey.db', await fileBody(copy)]];
  const list: BackupList = { v: 1, name, database: ring, files: parts.map(([file, b]) => [file, b.size, b.sha256]), objects, absent };
  const files = [['LIST.json', small(list)] as const, ...parts].map(([file, b]) => ({ name: file, size: b.size, bytes: b.stream() as AsyncIterable<Buffer> }));
  const locked = inWork(`${name}.age`);
  await save(locked, lockAge([...keys, readRecipient(once.recipient)!], tar(files)));
  const body = await fileBody(locked);

  const until = place.kind === 'storage' && lockDays() ? new Date(Date.now() + lockDays() * DAY) : null;
  const signature: Signature = { size: body.size, sha256: body.sha256, by: signedBy(), seal: sign(null, signedText(name, body), signer()).toString('base64url') };
  await place.add(`snapshots/${name}.age`, body, until);
  await place.add(`snapshots/${name}.sig`, small(signature), until);
  rmSync(locked);

  await checkWithTheProgram(place, name, once.secret);
  await holdObjects(place, name);
  const held = await place.heldUntil(`snapshots/${name}.age`);
  if (until && !held) throw new Error('BACKUP_LOCK_DAYS is set, but the storage lets backups be removed. Turn on Object Lock for the bucket.');
  if (missing) console.warn(`[backup] ${missing} files of customers are missing or damaged. The security log says which.`);
  return { place: place.name, ok: true, size: body.size, objects: objects.length, added, missing, heldUntil: held?.toISOString() ?? null };
}

/** `build/restore.mjs`, the same program that somebody uses on the day everything is lost. */
const program = (): string | undefined => [process.argv[1] ?? '', dirname(process.argv[1] ?? '')].map((d) => resolve(d, 'restore.mjs')).find((p) => existsSync(p));

/** Runs beside the site, so reading a big database doesn't make visitors wait. */
async function checkWithTheProgram(place: Place, name: string, secret: string): Promise<void> {
  const path = program();
  if (!path) throw new Error('This only works with the built site: build it, and start it with node build.');
  // It only gets to know what it needs. The keys of the site aren't part of that.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(BACKUP_|NODE_|SSL_|PATH$|HOME$|TZ$|\w*_proxy$)/i.test(k)));
  const child = spawn(process.execPath, [path, '--check', '--key', '-', '--from', name, '--place', place.kind, '--work', resolve(workDir(), 'check'), '--signed-by', signedBy(), '--sample', '20'], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdin.end(secret);
  let said = '';
  for (const out of [child.stdout, child.stderr]) out.on('data', (d: Buffer) => { said = (said + d).slice(-4000); });
  const code = await new Promise<number | null>((ok, no) => child.once('error', no).once('close', ok));
  if (code !== 0) throw new Error(`The check failed: ${said.trim().split('\n').at(-1) || `it stopped with ${code}`}`);
}

// ─── What stays and what goes ───────────────────────────────────────────────

/** Everything of the last two days, after that one a day. */
function toKeep(names: string[], now: number): Set<string> {
  const keep = new Set<string>();
  const days = new Set<string>();
  for (const name of names) {
    const age = now - timeOf(name);
    if (age > keepDays() * DAY) continue;
    const day = name.slice(0, 10);
    if (age <= 2 * DAY || !days.has(day)) keep.add(name);
    days.add(day);
  }
  return keep;
}

/** The backups that worked in this place, the newest first. */
async function goodIn(place: Place): Promise<{ name: string; places: Result[] }[]> {
  const { rows } = await (await db()).execute("SELECT name, places FROM telebey_backups WHERE state <> 'running' ORDER BY name DESC");
  return rows.map((r) => ({ name: String(r.name), places: JSON.parse(String(r.places)) as Result[] })).filter((b) => b.places.some((p) => p.ok && !p.gone && p.place === place.name));
}

async function tidy(place: Place, newest: string): Promise<void> {
  const client = await db();
  const names = await snapshotsIn(place);
  // One that didn't work can't stand for a whole day. One that this database doesn't know was made before it, and gets the benefit of the doubt.
  const known = new Set((await client.execute('SELECT name FROM telebey_backups')).rows.map((r) => String(r.name)));
  const good = new Set([newest, ...(await goodIn(place)).map((b) => b.name)]);
  const keep = toKeep(names.filter((n) => good.has(n) || !known.has(n)), Date.now());
  for (const name of names) {
    if (keep.has(name)) continue;
    if (!(await place.remove(`snapshots/${name}.age`))) return; // the storage has rules of its own for this
    await place.remove(`snapshots/${name}.sig`);
  }
  const oldest = [...keep].sort()[0];
  const { rows } = await client.execute({ sql: 'SELECT name FROM telebey_backup_objects WHERE place = ? AND last_in < ?', args: [place.name, oldest] });
  for (const r of rows) {
    if (!(await place.remove(`objects/${r.name}`))) return;
    await client.execute({ sql: 'DELETE FROM telebey_backup_objects WHERE place = ? AND name = ?', args: [place.name, String(r.name)] });
  }
}

/** Backups don't go away by themselves before their time. */
async function lookForGone(place: Place): Promise<void> {
  const there = new Set(await snapshotsIn(place));
  const good = await goodIn(place);
  const keep = toKeep(good.map((b) => b.name), Date.now());
  const gone = good.filter((b) => keep.has(b.name) && !there.has(b.name));
  if (!gone.length) return;
  await note('backup.gone', { target: place.name, details: { backups: gone.length, latest: gone[0].name } });
  const client = await db();
  for (const b of gone) {
    for (const p of b.places) if (p.place === place.name) p.gone = true;
    await client.execute({ sql: 'UPDATE telebey_backups SET places = ? WHERE name = ?', args: [JSON.stringify(b.places), b.name] });
  }
}

// ─── Now and then ───────────────────────────────────────────────────────────

export const backupRunning = (): boolean => running !== null;

/** Makes one, in every place. Only one at a time. True when it is good everywhere. */
export const backUp = (): Promise<boolean> => (running ??= make().finally(() => { running = null; }));

async function make(): Promise<boolean> {
  const client = await db();
  // No two have the same name, not even in the same second.
  const [last] = await listBackups(1);
  if (last?.name === nameOf(new Date())) await new Promise((ok) => setTimeout(ok, 1000));
  const at = new Date();
  const name = nameOf(at);
  await cloudDb(); // its tables have to be in the copy
  await client.execute({ sql: "INSERT OR REPLACE INTO telebey_backups (name, started_at, state) VALUES (?, ?, 'running')", args: [name, at.toISOString()] });
  const results: Result[] = [];
  let why = '';
  try {
    const places = backupPlaces();
    const found = await backupKeys();
    if (!found) throw new Error('There is no key to lock backups for yet.');
    if (!places.length) throw new Error('There is no place for backups yet.');
    const keys = found.keys.map((k) => readRecipient(k));
    if (keys.includes(null)) throw new Error('BACKUP_KEY isn’t the public part of a key. It starts with age1.');
    rmSync(workDir(), { recursive: true, force: true });
    mkdirSync(workDir(), { mode: 0o700 });
    // The copy, the backup, and both once more for the check.
    const { bavail, bsize } = statfsSync(workDir());
    const file = dbFile();
    if (file && bavail * bsize < 5 * statSync(file).size + 200 * 1024 ** 2) throw new Error('There is too little room on the disk of the site to make a backup.');
    const copy = inWork('telebey.db');
    const ring = await copyDb(copy);
    for (const place of places) {
      try {
        await lookForGone(place);
        const result = await backUpTo(place, name, copy, ring, keys as Buffer[]);
        results.push(result);
        await tidy(place, name).catch((err) => {
          console.error('[backup]', err);
          result.why = `Old backups could not be removed: ${messageOf(err)}`;
        });
      } catch (err) {
        console.error('[backup]', err);
        results.push({ place: place.name, ok: false, why: messageOf(err) });
        // Nobody should pick this one on a bad day.
        for (const end of ['sig', 'age']) await place.remove(`snapshots/${name}.${end}`).catch(() => false);
      }
    }
  } catch (err) {
    console.error('[backup]', err);
    why = messageOf(err);
  } finally {
    rmSync(workDir(), { recursive: true, force: true });
  }
  const bad = results.filter((r) => !r.ok);
  const good = results.length > 0 && !bad.length;
  why ||= bad.map((r) => `${r.place}: ${r.why}`).join(' ');
  const best = results.find((r) => r.ok);
  await client.execute({
    sql: 'UPDATE telebey_backups SET ended_at = ?, state = ?, size = ?, objects = ?, added = ?, places = ?, why = ? WHERE name = ?',
    args: [new Date().toISOString(), good ? 'good' : best ? 'partly' : 'bad', best?.size ?? 0, best?.objects ?? 0, best?.added ?? 0, JSON.stringify(results), why.slice(0, 1000), name]
  });
  await client.execute({ sql: 'DELETE FROM telebey_backups WHERE started_at < ?', args: [new Date(Date.now() - (keepDays() + 60) * DAY).toISOString()] });
  if (good) await note('backup.good', { target: name, details: { size: best?.size ?? 0, files: best?.objects ?? 0 } });
  else await note('backup.failed', { target: name, details: { why } });
  return good;
}

export interface BackupRow {
  name: string;
  startedAt: string;
  endedAt: string | null;
  state: 'running' | 'good' | 'partly' | 'bad';
  size: number;
  objects: number;
  added: number;
  why: string;
  places: Result[];
}
export async function listBackups(limit = 60): Promise<BackupRow[]> {
  const { rows } = await (await db()).execute({ sql: 'SELECT * FROM telebey_backups ORDER BY name DESC LIMIT ?', args: [limit] });
  return rows.map((r) => ({
    name: String(r.name), startedAt: String(r.started_at), endedAt: r.ended_at ? String(r.ended_at) : null,
    // One that was cut off by a restart never ended.
    state: r.state === 'running' && !running ? 'bad' : (String(r.state) as BackupRow['state']),
    size: Number(r.size), objects: Number(r.objects), added: Number(r.added), why: String(r.why), places: JSON.parse(String(r.places)) as Result[]
  }));
}

/** A copy on the same disk is gone when the disk is. */
const onOurDisk = (dir: string): boolean => existsSync(dir) && statSync(dir).dev === statSync(dataDir()).dev;

export async function backupState() {
  const list = await listBackups();
  const good = list.find((b) => b.state === 'good') ?? null;
  const key = await backupKeys();
  return {
    key, signedBy: signedBy(), running: backupRunning(), list,
    places: backupPlaces().map((p) => ({ kind: p.kind, name: p.name, there: p.kind === 'storage' || existsSync(p.name), sameDisk: p.kind === 'folder' && onOurDisk(p.name) })),
    hours: every() / HOUR, keepDays: keepDays(), lockDays: lockDays(),
    localDb: dbFile() !== null,
    lastGood: good?.name ? new Date(timeOf(good.name)).toISOString() : null,
    late: !good || Date.now() - timeOf(good.name) > 2 * every()
  };
}

async function whenDue(): Promise<void> {
  if (running || !backupPlaces().length || !(await backupKeys())) return;
  const [last] = await listBackups(1);
  // After one that failed, not at once again: every try costs time and space.
  const wait = last && last.state !== 'good' ? Math.min(every(), HOUR) : every();
  if (!last || Date.now() - Date.parse(last.startedAt) >= wait) await backUp();
}

/** Says so in the log, because everything from after that backup is gone. */
async function noteRestore(): Promise<void> {
  const client = await db();
  const [row] = (await client.execute("SELECT value FROM telebey_meta WHERE key = 'restored'")).rows;
  if (!row) return;
  await note('backup.restored', { target: (JSON.parse(String(row.value)) as { from: string }).from });
  await client.execute("DELETE FROM telebey_meta WHERE key = 'restored'");
}

let started = false;
export function startBackups(): void {
  if (building || started) return;
  started = true;
  void noteRestore().catch((err) => console.error('[backup]', err));
  const go = () => void whenDue().catch((err) => console.error('[backup]', err));
  setTimeout(go, 60_000).unref();
  setInterval(go, 10 * 60_000).unref();
}
