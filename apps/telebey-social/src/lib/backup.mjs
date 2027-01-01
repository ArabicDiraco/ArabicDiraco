import { createHash, randomBytes } from 'node:crypto';
import { closeSync, createReadStream, createWriteStream, mkdirSync, openSync, readdirSync, readSync, renameSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { getDb, listBackups, logAudit, noteBackup } from './db.mjs';
import { getFile, putFile } from './s3.mjs';
import { openBackup, sealBackup } from './vault.mjs';

/**
 * A copy of the whole database: taken while the chatbot works, opened and checked, made small, and locked with DATA_KEY. It only counts
 * after it was unlocked again and gave the same bytes. Without DATA_KEY nobody opens it, not you either, so keep that somewhere else.
 */

const setting = (name) => (process.env[name] || '').trim();
export const backupDir = () => resolve(setting('BACKUP_DIR') || './backups');
const PATTERN = /^telebey-social-\d{8}T\d{6}Z(?:-[0-9a-f]{4})?\.backup$/;
const DAY = 86_400_000;

/** The three buckets, each with the region it is in. */
const PLACES = [
  ['singapore', 'S3_BACKUP_BUCKET_PRIMARY', 'S3_BACKUP_REGION_PRIMARY', 'ap-southeast-1'],
  ['stockholm', 'S3_BACKUP_BUCKET_STOCKHOLM', 'S3_BACKUP_REGION_STOCKHOLM', 'eu-north-1'],
  ['frankfurt', 'S3_BACKUP_BUCKET_FRANKFURT', 'S3_BACKUP_REGION_FRANKFURT', 'eu-central-1']
];
export const backupPlaces = () => PLACES.filter(([, bucket]) => setting(bucket)).map(([name, bucket, region, usual]) => ({ name, bucket: setting(bucket), region: setting(region) || usual }));

const hashOf = async (stream) => {
  const hash = createHash('sha256');
  for await (const part of stream) hash.update(part);
  return hash.digest('hex');
};

/** Opens a copy and counts what is in it. Throws when something is wrong with it. */
export function checkCopy(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const said = String(db.prepare('PRAGMA integrity_check').get().integrity_check);
    if (said !== 'ok') throw new Error(`The copy is damaged: ${said.slice(0, 100)}`);
    return { messages: Number(db.prepare('SELECT COUNT(*) AS c FROM social_messages').get().c) };
  } finally {
    db.close();
  }
}

/** Unlocks a backup: `from` is a file here, `target` makes what it goes into. Throws when a single byte is wrong, or when the key is. */
async function unlockTo(from, target) {
  const size = statSync(from).size;
  const front = Buffer.alloc(20);
  const end = Buffer.alloc(16);
  const fd = openSync(from, 'r');
  try {
    if (size < 37) throw new Error('This is no backup of the chatbot.');
    readSync(fd, front, 0, 20, 0);
    readSync(fd, end, 0, 16, size - 16);
  } finally {
    closeSync(fd);
  }
  const opened = openBackup(front, end);
  await pipeline(createReadStream(from, { start: 20, end: size - 17 }), opened, createGunzip(), target());
}

export async function makeBackup() {
  const dir = backupDir();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = `telebey-social-${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}-${randomBytes(2).toString('hex')}.backup`;
  const copy = join(dir, `.${file}.copy`);
  const part = join(dir, `.${file}.part`);
  try {
    getDb().exec(`VACUUM INTO '${copy.replaceAll("'", "''")}'`);
    const { messages } = checkCopy(copy);
    const { front, cipher } = sealBackup();
    let first = true;
    // The seal is only known at the end, and says that nothing in front of it was changed.
    const wrap = new Transform({
      transform(chunk, _enc, done) {
        if (first) this.push(front);
        first = false;
        done(null, chunk);
      },
      flush(done) {
        this.push(cipher.getAuthTag());
        done();
      }
    });
    await pipeline(createReadStream(copy), createGzip(), cipher, wrap, createWriteStream(part, { mode: 0o600 }));
    const again = createHash('sha256');
    await unlockTo(part, () => async (stream) => { for await (const p of stream) again.update(p); });
    if (again.digest('hex') !== (await hashOf(createReadStream(copy)))) throw new Error('The backup doesn’t give back what went in.');
    renameSync(part, join(dir, file));
    const bytes = statSync(join(dir, file)).size;
    noteBackup({ file, bytes, messages, places: { here: 'ok' } });
    logAudit('system', 'DB_BACKUP', file, `${messages} messages`);
    return { file, bytes, messages };
  } catch (err) {
    noteBackup({ file, error: err instanceof Error ? err.message : String(err) });
    throw err;
  } finally {
    rmSync(copy, { force: true });
    rmSync(part, { force: true });
  }
}

/** Brings every copy that isn't in a bucket yet to that bucket. What fails is tried again the next time, and shows in Admin. */
export async function sendBackups() {
  const dir = backupDir();
  const here = new Set(files(dir));
  let sent = 0;
  for (const b of listBackups(50).filter((x) => here.has(x.file))) {
    const places = { ...b.places };
    let error = '';
    for (const place of backupPlaces().filter((p) => places[p.name] !== 'ok')) {
      try {
        await putFile(place, `telebey-social/${b.file}`, join(dir, b.file), await hashOf(createReadStream(join(dir, b.file))));
        places[place.name] = 'ok';
        sent++;
      } catch (err) {
        places[place.name] = 'failed';
        error = `${place.name}: ${err instanceof Error ? err.message : err}`;
        console.error('[telebey-social] backup', error);
      }
    }
    if (JSON.stringify(places) !== JSON.stringify(b.places) || error !== b.error) noteBackup({ ...b, places, error });
  }
  return sent;
}

const files = (dir) => {
  try { return readdirSync(dir).filter((f) => PATTERN.test(f)).sort(); } catch { return []; }
};
/** Old copies on this server go, but never the newest three. What is in the buckets stays: the rules of the bucket decide about that. */
export function dropOldBackups() {
  const dir = backupDir();
  const days = Number(setting('BACKUP_RETENTION_DAYS')) || 14;
  const old = files(dir).slice(0, -3).filter((f) => statSync(join(dir, f)).mtimeMs < Date.now() - days * DAY);
  old.forEach((f) => rmSync(join(dir, f)));
  return old.length;
}

/** For Admin: when the last good copy was made, and where it is. */
export function backupStatus() {
  const all = listBackups(5);
  const lastGood = all.find((b) => b.places.here === 'ok') || null;
  const hours = (Number(setting('BACKUP_INTERVAL_SECONDS')) || 86_400) / 3600;
  return { last: all, lastGood, late: !lastGood || Date.now() - Date.parse(lastGood.at) > (hours + 2) * 3_600_000, buckets: backupPlaces().map((p) => p.name) };
}

/** Puts a backup back as a new database. The old one stays, with another name. `from` is a file, or `<singapore|stockholm|frankfurt>:<name>`. */
export async function restoreBackup(from, target) {
  const place = backupPlaces().find((p) => from.startsWith(`${p.name}:`));
  let file = resolve(from);
  const work = `${resolve(target)}.${randomBytes(4).toString('hex')}`;
  mkdirSync(dirname(work), { recursive: true });
  try {
    if (place) {
      file = `${work}.backup`;
      await pipeline(await getFile(place, `telebey-social/${basename(from.slice(place.name.length + 1))}`), createWriteStream(file, { mode: 0o600 }));
    }
    await unlockTo(file, () => createWriteStream(`${work}.new`, { mode: 0o600 }));
    const found = checkCopy(`${work}.new`);
    const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    let old = '';
    for (const end of ['', '-wal', '-shm']) {
      try {
        renameSync(`${resolve(target)}${end}`, `${resolve(target)}.before-${stamp}${end}`);
        old ||= `${resolve(target)}.before-${stamp}`;
      } catch { /* wasn't there */ }
    }
    renameSync(`${work}.new`, resolve(target));
    return { ...found, old };
  } finally {
    rmSync(`${work}.new`, { force: true });
    rmSync(`${work}.backup`, { force: true });
  }
}
