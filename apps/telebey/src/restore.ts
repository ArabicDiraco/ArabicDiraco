/**
 * Puts a backup back. `pnpm build` makes build/restore.mjs of it, so it is on every server that runs the site. The site also runs it with
 * --check after each backup it makes, so on the day it is really needed it has worked thousands of times.
 */
import { createHash, createPublicKey, verify } from 'node:crypto';
import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { createClient, type Client } from '@libsql/client';
import { geoConfigPath } from '@arabicdiraco/geo-guard';
import { openAge, readIdentities } from './lib/server/age';
import { backupPlaces, fileBody, fileOf, nameOf, signedText, snapshotsIn, timeOf, type BackupList, type Place, type Signature } from './lib/server/backupPlace';
import { FRONT, lockName, openPieces, readFront } from './lib/server/cloudLock';
import { cloudDir, dataDir, dbFile, uploadsDir } from './lib/server/places';
import { s3Call, s3From, s3Problem } from './lib/server/s3';
import { untar } from './lib/server/tar';
import { hasRing, keepRing, keyFor, takeRing } from './lib/server/vault';

const HELP = `Puts a backup of Telebey back.

  node build/restore.mjs --key my-key.txt            puts the newest backup back
  node build/restore.mjs --key my-key.txt --check    opens it and looks at everything in it, and changes nothing
  node build/restore.mjs --list                      shows which backups there are

  --from 2026-12-25T06-00-00Z    another one than the newest
  --place /mnt/backup            a folder with backups. Otherwise BACKUP_DIR and BACKUP_S3_… say where they are, as on the server
  --signed-by KEY                who has to have signed it, when your key file doesn’t say so
  --no-signature                 go on without knowing who made it
  --skip-missing                 finish it although some files didn’t come back

Run it where the site runs, with the same settings and with the site stopped. There can’t be a database yet: it never writes over anything.`;

const { values: ask } = parseArgs({
  options: {
    key: { type: 'string' }, from: { type: 'string' }, place: { type: 'string' }, list: { type: 'boolean' }, check: { type: 'boolean' }, help: { type: 'boolean' },
    'signed-by': { type: 'string' }, 'no-signature': { type: 'boolean' }, 'skip-missing': { type: 'boolean' }, work: { type: 'string' }, sample: { type: 'string' }
  }
});
const say = (text: string) => console.log(text);
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;
const when = (name: string) => `${new Date(timeOf(name)).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })} UTC`;

async function together(bytes: AsyncIterable<Buffer>): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of bytes) parts.push(part);
  return Buffer.concat(parts);
}
/** Writes it down, and says what it was. */
async function save(path: string, bytes: AsyncIterable<Buffer>): Promise<{ size: number; sha256: string }> {
  const hash = createHash('sha256');
  let size = 0;
  mkdirSync(dirname(path), { recursive: true });
  await pipeline(bytes, new Transform({ transform(part: Buffer, _, done) { hash.update(part); size += part.length; done(null, part); } }), createWriteStream(path, { mode: 0o600, flush: true }));
  return { size, sha256: hash.digest('hex') };
}

function places(): Place[] {
  const all = backupPlaces({ oldest: true, ...(ask.place && !['folder', 'storage'].includes(ask.place) ? { dir: ask.place } : {}) });
  const found = ask.place ? all.filter((p) => (ask.place === 'storage' ? p.kind === 'storage' : p.kind === 'folder')) : all;
  if (!found.length) throw new Error('Where are the backups? Set BACKUP_DIR or BACKUP_S3_ENDPOINT and the rest as on the server, or give the folder with --place.');
  return found;
}

/** The place with the backup that was asked for, or with the newest one. */
async function choose(): Promise<{ place: Place; name: string }> {
  const found: { place: Place; name: string }[] = [];
  const wrong: string[] = [];
  for (const place of places()) {
    try {
      found.push(...(await snapshotsIn(place)).map((name) => ({ place, name })));
    } catch (err) {
      // The other place can still have them.
      wrong.push(err instanceof Error ? err.message : String(err));
    }
  }
  for (const w of wrong) say(`Skipped: ${w}`);
  const best = found.filter((f) => !ask.from || f.name === ask.from).sort((a, b) => (a.name < b.name ? 1 : -1))[0];
  if (!best) throw new Error(ask.from ? `There is no backup called ${ask.from}. --list shows which there are.` : 'There are no backups here.');
  return best;
}

async function checkSignature(place: Place, name: string, keyFile: string): Promise<Signature> {
  const text = await place.read(`snapshots/${name}.sig`);
  if (!text) throw new Error('This backup isn’t signed, so somebody else may have put it there. Take another one.');
  const signature = JSON.parse((await together(text)).toString()) as Signature;
  const wanted = ask['signed-by'] ?? /^#.*signed by:?\s+([\w-]{43})\s*$/im.exec(keyFile)?.[1];
  if (!wanted && !ask['no-signature']) {
    throw new Error(`Your key file doesn’t say who signs your backups, so nobody can tell whether this one is yours. It was signed by ${signature.by}. If you know that one, add --signed-by ${signature.by}. To go on without knowing, add --no-signature.`);
  }
  if (wanted && signature.by !== wanted) throw new Error(`Another server made this backup, not the one in your key file. It was signed by ${signature.by}.`);
  const key = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(signature.by, 'base64url')]), format: 'der', type: 'spki' });
  if (!verify(null, signedText(name, signature), key, Buffer.from(signature.seal, 'base64url'))) throw new Error('The signature of this backup is wrong, so somebody changed it. Take another one.');
  return signature;
}

interface Opened {
  list: BackupList;
  /** The database, still locked, on our own disk. */
  db: string;
  geo: string;
  counts: Record<string, number>;
}

/** Opens a backup in `work`. Throws when anything in it isn't right. */
async function open(place: Place, name: string, secrets: Buffer[], keyFile: string, work: string): Promise<Opened> {
  const signature = await checkSignature(place, name, keyFile);
  const locked = await place.read(`snapshots/${name}.age`);
  if (!locked) throw new Error(`The backup ${name} is gone.`);
  const file = resolve(work, 'backup.age');
  const got = await save(file, locked);
  if (got.size !== signature.size || got.sha256 !== signature.sha256) throw new Error('This backup isn’t the one that was signed: it was changed or cut short.');

  let list: BackupList | null = null;
  const left = new Set<string>();
  for await (const part of untar(openAge(secrets, createReadStream(file)))) {
    if (!list) {
      if (part.name !== 'LIST.json') throw new Error('This backup doesn’t say what is in it.');
      list = JSON.parse((await together(part.bytes)).toString()) as BackupList;
      if (list.v !== 1 || list.name !== name) throw new Error('This is another backup than its name says.');
      for (const [n] of list.files) left.add(n);
      continue;
    }
    const row = list.files.find(([n]) => n === part.name);
    if (!row || !left.delete(part.name)) throw new Error(`${part.name} doesn’t belong in this backup.`);
    const saved = await save(resolve(work, part.name), part.bytes);
    if (saved.size !== row[1] || saved.sha256 !== row[2]) throw new Error(`${part.name} in this backup is damaged.`);
  }
  if (!list || left.size) throw new Error(`Missing in this backup: ${[...left].join(', ') || 'everything'}.`);
  rmSync(file);

  takeRing(JSON.parse(readFileSync(resolve(work, 'keyring.json'), 'utf8')) as { id: string; key: string }[]);
  rmSync(resolve(work, 'keyring.json'));
  const db = resolve(work, 'telebey.db');
  const client = openDb(db, list.database);
  try {
    const [state] = (await client.execute('PRAGMA integrity_check')).rows;
    if (state?.integrity_check !== 'ok') throw new Error(`The database in this backup is damaged: ${String(state?.integrity_check).slice(0, 200)}`);
    const counts: Record<string, number> = {};
    for (const [what, table] of [['orders', 'telebey_orders'], ['SIMs', 'telebey_sims'], ['files', 'telebey_cloud_files']]) {
      counts[what] = Number((await client.execute(`SELECT COUNT(*) AS n FROM ${table}`)).rows[0].n);
    }
    // Every file that a customer sees in the list has to be in the backup, or be known to be missing.
    const have = new Set([...list.objects.map(([n]) => fileOf(n)), ...list.absent].map((n) => n.split('/').at(-1)));
    const { rows } = await client.execute('SELECT storage_name AS n FROM telebey_cloud_files UNION ALL SELECT storage_name FROM telebey_cloud_file_versions');
    const lost = rows.filter((r) => !have.has(String(r.n)));
    if (lost.length) throw new Error(`${many(lost.length, 'file')} of customers aren’t in this backup, such as ${lost[0].n}.`);
    return { list, db, geo: resolve(work, 'geo-rules.json'), counts };
  } finally {
    client.close();
  }
}
const openDb = (file: string, ring: string): Client => createClient({ url: `file:${file}`, encryptionKey: keyFor('database', ring).toString('hex') });

/** Throws when a file isn't what was put in the backup, or when its lock doesn't open. */
async function sure(object: string, path: string, size: number, sha256: string): Promise<void> {
  const body = await fileBody(path);
  if (body.size !== size || body.sha256 !== sha256) throw new Error('It was changed or cut short.');
  if (!object.startsWith('cloud/')) return;
  const front = readFront(lockName(fileOf(object).split('/').at(-1)!), await together(createReadStream(path, { end: FRONT - 1 })));
  let n = 0;
  if (front) for await (const piece of openPieces(front.key, 0, createReadStream(path, { start: FRONT }))) n += piece.length;
  if (n !== front?.size) throw new Error('Its lock doesn’t open.');
}

/** Looks whether the files are there, and opens some of them, or all. */
async function checkObjects(place: Place, list: BackupList, work: string): Promise<number> {
  const there = await place.list('objects/');
  const lost = list.objects.filter(([name, size]) => there.get(`objects/${name}`) !== size);
  if (lost.length) throw new Error(`${many(lost.length, 'file')} that belong to this backup are gone or cut short, such as ${lost[0][0]}.`);
  const some = ask.sample ? [...list.objects].sort(() => Math.random() - 0.5).slice(0, Number(ask.sample)) : list.objects;
  const temp = resolve(work, 'object');
  for (const [name, size, sha256] of some) {
    const bytes = await place.read(`objects/${name}`);
    if (!bytes) throw new Error(`${name} is gone.`);
    await save(temp, bytes);
    await sure(name, temp, size, sha256).catch((err) => { throw new Error(`${name}: ${err instanceof Error ? err.message : err}`); });
  }
  return some.length;
}

// ─── Putting it back ────────────────────────────────────────────────────────

const markFile = () => resolve(dataDir(), 'restoring');

/** The folder of the files can be on another disk. */
function move(from: string, to: string): void {
  mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
  try {
    renameSync(from, to);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
    copyFileSync(from, `${to}.part`);
    renameSync(`${to}.part`, to);
    rmSync(from);
  }
}

/** Where a file goes: to the disk, or to the object storage that Cloud uses. */
async function putObject(place: Place, [object, size, sha256]: BackupList['objects'][number], secrets: Buffer[], work: string): Promise<void> {
  const [kind, ...rest] = fileOf(object).split('/');
  const s3 = kind === 'cloud' ? s3From('TELEBEY_CLOUD_S3') : null;
  const to = resolve(kind === 'cloud' ? cloudDir() : uploadsDir(), ...rest);
  if (s3) {
    const res = await s3Call(s3, 'HEAD', rest.join('/'));
    if (res.ok && Number(res.headers.get('content-length')) === size) return;
  } else if (existsSync(to)) return; // from the last try: it only gets its name once it is whole
  const bytes = await place.read(`objects/${object}`);
  if (!bytes) throw new Error('It is gone.');
  const temp = resolve(work, 'object');
  await save(temp, bytes);
  await sure(object, temp, size, sha256);
  if (s3) {
    const res = await s3Call(s3, 'PUT', rest.join('/'), { body: await fileBody(temp), headers: { 'content-type': 'application/octet-stream' } });
    if (!res.ok) throw new Error(`The storage didn’t take it (${await s3Problem(res)}).`);
    return;
  }
  if (kind === 'uploads') {
    await save(`${temp}.open`, openAge(secrets, createReadStream(temp)));
    renameSync(`${temp}.open`, temp);
  }
  move(temp, to);
}

/** What was true then but shouldn't come back: who was signed in, and uploads that were halfway. */
async function prepare(db: string, place: Place, name: string, list: BackupList): Promise<void> {
  const client = openDb(db, list.database);
  try {
    const tables = new Set((await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'")).rows.map((r) => String(r.name)));
    const empty = ['telebey_sessions', 'telebey_admin_passes', 'telebey_admin_tickets', 'telebey_email_codes', 'telebey_cloud_wireless_sessions', 'telebey_cloud_upload_sessions'];
    await client.batch(
      [
        ...empty.filter((t) => tables.has(t)).map((t) => `DELETE FROM ${t}`),
        { sql: 'INSERT OR REPLACE INTO telebey_meta (key, value) VALUES (?, ?)', args: ['restored', JSON.stringify({ from: name, at: new Date().toISOString() })] },
        // Files that are in this place don't have to go there again, and older backups may still need every one of them.
        { sql: 'UPDATE telebey_backup_objects SET last_in = ?', args: [nameOf(new Date())] },
        {
          sql: `INSERT OR REPLACE INTO telebey_backup_objects (place, name, file, size, sha256, last_in)
            SELECT ?, json_extract(value, '$[0]'), json_extract(value, '$[3]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), ? FROM json_each(?)`,
          args: [place.name, nameOf(new Date()), JSON.stringify(list.objects.map((o) => [...o, fileOf(o[0])]))]
        }
      ],
      'write'
    );
  } finally {
    client.close();
  }
}

async function putBack(place: Place, name: string, secrets: Buffer[], keyFile: string): Promise<void> {
  const db = dbFile();
  if (!db) throw new Error('TELEBEY_DATABASE_URL says that the database is on another server. Put it back there.');
  const busy = existsSync(markFile()) ? readFileSync(markFile(), 'utf8').trim() : '';
  if (busy && busy !== name) throw new Error(`The backup of ${when(busy)} is only partly put back. Go on with --from ${busy}, or empty ${dataDir()} first.`);
  if (!busy && (existsSync(db) || hasRing())) throw new Error(`There is a site in ${dataDir()} already, and this never writes over anything. Move that folder away first.`);

  // On the same disk, so files only have to change their name.
  const work = resolve(dataDir(), 'restore-work');
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { mode: 0o700 });
  const opened = await open(place, name, secrets, keyFile, work);
  writeFileSync(markFile(), `${name}\n`);
  // Without the keyring the site doesn't start, so that comes last. Until then nobody can use half a site.
  if (!existsSync(db)) {
    await prepare(opened.db, place, name, opened.list);
    move(opened.db, db);
  }
  say(`The database is back, with ${many(opened.counts.orders, 'order')}, ${many(opened.counts.SIMs, 'SIM')} and ${many(opened.counts.files, 'file')} of Telebey Cloud.`);

  const geo = geoConfigPath();
  if (existsSync(geo)) say(`The country rules in ${geo} stay as they are.`);
  else {
    mkdirSync(dirname(geo), { recursive: true });
    writeFileSync(geo, readFileSync(opened.geo));
    say('The country rules are back.');
  }

  const failed: string[] = [];
  let done = 0;
  for (const one of opened.list.objects) {
    try {
      await putObject(place, one, secrets, work);
    } catch (err) {
      failed.push(`${fileOf(one[0])}: ${err instanceof Error ? err.message : err}`);
    }
    if (++done % 500 === 0) say(`${done} of ${many(opened.list.objects.length, 'file')}…`);
  }
  say(`${many(done - failed.length, 'file')} are back.`);
  if (opened.list.absent.length) say(`${many(opened.list.absent.length, 'file')} were already missing when this backup was made.`);
  if (failed.length) {
    for (const f of failed.slice(0, 20)) say(`  ${f}`);
    if (!ask['skip-missing']) throw new Error(`${many(failed.length, 'file')} didn’t come back. Run this again to try those once more, or add --skip-missing to go on without them.`);
  }
  if (!hasRing()) keepRing();
  rmSync(work, { recursive: true, force: true });
  rmSync(markFile());
  say(`\nDone. This is the site as it was on ${when(name)}. Start it, and look at Go Live in Admin.`);
  say('Everybody has to sign in again. Orders and payments from after that moment are in Stripe and with your supplier, but not here.');
}

async function main(): Promise<void> {
  if (ask.help) return say(HELP);
  if (ask.list) {
    for (const place of places()) {
      const names = await snapshotsIn(place);
      say(`${place.name}: ${many(names.length, 'backup')}`);
      for (const name of names) say(`  ${name}   ${when(name)}`);
    }
    return;
  }
  if (!ask.key) return say(HELP);
  const keyFile = readFileSync(ask.key === '-' ? 0 : ask.key, 'utf8');
  const secrets = readIdentities(keyFile);
  if (!secrets.length) throw new Error('There is no key in that file. It has a line that starts with AGE-SECRET-KEY-1.');
  const { place, name } = await choose();
  if (!ask.check) return putBack(place, name, secrets, keyFile);

  const work = ask.work ?? mkdtempSync(resolve(tmpdir(), 'telebey-restore-'));
  mkdirSync(work, { recursive: true, mode: 0o700 });
  try {
    const { list, counts } = await open(place, name, secrets, keyFile, work);
    const looked = await checkObjects(place, list, work);
    say(`The backup of ${when(name)} is good. It has ${many(counts.orders, 'order')}, ${many(counts.SIMs, 'SIM')} and ${many(counts.files, 'file')} of Telebey Cloud. All ${list.objects.length} files are there, and ${looked} of them were opened.`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

process.umask(0o077);
await main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
