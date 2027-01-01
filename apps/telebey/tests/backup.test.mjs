// Backups: what is in them, whom they open for, and whether a whole site comes back from one.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { newIdentity } from '../src/lib/server/age.ts';
import { openDb, openFile, ownerFolder, ringOf } from './kit/keys.mjs';
import { openSite, until } from './kit/site.mjs';

const RESTORE = resolve(import.meta.dirname, '../build/restore.mjs');
const root = mkdtempSync(join(tmpdir(), 'telebey-backup-'));
const place = join(root, 'place');
const mine = newIdentity();
const keyFile = join(root, 'key.txt');
const photo = randomBytes(300_000);
const letter = Buffer.from('Dear Amal, this is a secret letter.');
const picture = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), randomBytes(5000)]);
let site, amal, admin, media;
const hashes = {};

const api = (method, body, as = admin) => site.ask(method, '/api/telebey/backups', { as, body });
/** Makes one, and gives back what Admin sees of it. */
async function run() {
  const r = await api('POST', { action: 'run' });
  assert.equal(r.status, 200, r.text);
  const state = await until(async () => { const { json } = await api('GET'); return !json.running && json; }, 40);
  return state.list[0];
}
const restore = (args, { cwd = root, env = {} } = {}) => new Promise((ok) => {
  execFile(process.execPath, [RESTORE, ...args], { cwd, env: { PATH: process.env.PATH, ...env } }, (err, out, wrong) => ok({ code: err ? err.code : 0, text: out + wrong }));
});
const check = (dir = place, ...more) => restore(['--check', '--key', keyFile, '--place', dir, ...more]);
const names = (dir = place) => readdirSync(join(dir, 'snapshots')).filter((n) => n.endsWith('.age')).map((n) => n.slice(0, -4)).sort();
const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));

before(async () => {
  mkdirSync(place);
  site = await openSite({ env: { BACKUP_DIR: place } });
  amal = site.member('amal');
  admin = site.admin();
  for (const [name, bytes] of [['photo.zip', photo], ['letter.txt', letter]]) {
    const { status, json } = await site.upload(amal, name, bytes);
    assert.equal(status, 201, JSON.stringify(json));
    hashes[name] = json.uploaded[0].hash;
  }
  const r = await site.ask('POST', '/api/telebey/media', { as: admin, raw: picture, headers: { 'content-type': 'image/png' } });
  assert.equal(r.status, 201, r.text);
  media = r.json.url;
});
after(async () => { await site?.close(); rmSync(root, { recursive: true, force: true }); });

test('without a key nothing is made, and only an administrator can set one', async () => {
  const none = await run();
  assert.equal(none.state, 'bad');
  assert.match(none.why, /no key/);
  assert.equal((await api('GET', undefined, amal)).status, 401);
  assert.equal((await api('POST', { action: 'key', key: mine.recipient }, amal)).status, 401);
  assert.equal((await api('POST', { action: 'key', key: mine.secret })).status, 400, 'the secret part doesn’t belong here');
  const r = await api('POST', { action: 'key', key: mine.recipient });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json.key, { keys: [mine.recipient], from: 'admin' });
  writeFileSync(keyFile, `# Key for the backups of Telebey. Signed by: ${r.json.signedBy}\n${mine.secret}\n`);
});

test('a backup is made, opened again and counted as good', async () => {
  const b = await run();
  assert.equal(b.state, 'good', b.why);
  assert.equal(b.objects, 3);
  assert.equal(b.added, 3);
  assert.equal(b.places[0].missing, 0);
  assert.deepEqual(names(), [b.name]);
  assert.ok(!existsSync(join(site.dir, '.data/backup-work')), 'nothing is left behind');
  const again = await run();
  assert.equal(again.state, 'good', again.why);
  assert.equal(again.added, 0, 'files are only copied once');
  const { code, text } = await check();
  assert.equal(code, 0, text);
  assert.match(text, /All 3 files are there, and 3 of them were opened/);
});

test('nobody can read anything in the place where they are kept', () => {
  const words = ['amal', 'letter', 'SQLite format 3', mine.recipient, media.split('/').at(-1).split('.')[0]];
  for (const f of files(place)) {
    const bytes = readFileSync(f);
    for (const secret of [letter, photo.subarray(1000, 1032), picture.subarray(100, 132), ...words.slice(0, 4)]) assert.ok(!bytes.includes(secret), `${f} ${secret}`);
  }
});

test('the programs age and tar open one too', { skip: !has('age') && 'age isn’t installed' }, () => {
  const tar = execFileSync('age', ['-d', '-i', keyFile, join(place, 'snapshots', `${names().at(-1)}.age`)], { maxBuffer: 1e9 });
  const list = execFileSync('tar', ['-tf', '-'], { input: tar }).toString().trim().split('\n');
  assert.deepEqual(list, ['LIST.json', 'keyring.json', 'geo-rules.json', 'telebey.db']);
});
function has(program) { try { execFileSync(program, ['--version'], { stdio: 'pipe' }); return true; } catch { return false; } }

test('a changed, swapped, missing or strange backup is refused', async () => {
  const newest = names().at(-1);
  const broken = async (what, change, wanted) => {
    const dir = join(root, 'broken');
    cpSync(place, dir, { recursive: true });
    execFileSync('chmod', ['-R', 'u+w', dir]);
    change(dir);
    const { code, text } = await check(dir);
    assert.equal(code, 1, `${what}: ${text}`);
    assert.match(text, wanted, what);
    rmSync(dir, { recursive: true });
  };
  const at = (dir, end) => join(dir, 'snapshots', `${newest}.${end}`);
  const object = (dir, kind) => files(join(dir, 'objects', kind))[0];
  const flip = (path, n) => { const b = readFileSync(path); b[n < 0 ? b.length + n : n] ^= 1; writeFileSync(path, b); };
  await broken('one bit', (d) => flip(at(d, 'age'), 5000), /changed or cut short/);
  await broken('cut short', (d) => writeFileSync(at(d, 'age'), readFileSync(at(d, 'age')).subarray(0, -100)), /changed or cut short/);
  await broken('no signature', (d) => rmSync(at(d, 'sig')), /isn’t signed/);
  await broken('an older one under a new name', (d) => { for (const e of ['age', 'sig']) cpSync(join(d, 'snapshots', `${names(d)[0]}.${e}`), join(d, 'snapshots', `2099-01-01T00-00-00Z.${e}`)); }, /signature of this backup is wrong/);
  await broken('a file is gone', (d) => rmSync(object(d, 'cloud')), /1 file that belong|gone or cut short/);
  await broken('a file was changed', (d) => flip(object(d, 'cloud'), -1), /changed or cut short/);
  await broken('a picture was changed', (d) => flip(object(d, 'uploads'), -1), /changed or cut short/);

  // Somebody who knows the public key can make a file that opens. It isn't signed by this site.
  mkdirSync(join(root, 'other'));
  const other = await openSite({ env: { BACKUP_DIR: join(root, 'other'), BACKUP_KEY: mine.recipient } });
  try {
    const as = other.admin();
    const r = await other.ask('POST', '/api/telebey/backups', { as, body: { action: 'run' } });
    assert.equal(r.status, 200, r.text);
    await until(async () => !(await other.ask('GET', '/api/telebey/backups', { as })).json.running, 30);
    const { code, text } = await check(join(root, 'other'));
    assert.equal(code, 1);
    assert.match(text, /Another server made this backup/);
  } finally {
    await other.close();
  }
});

test('another key doesn’t open it, and a key file without a signer is refused', async () => {
  const wrong = join(root, 'wrong.txt');
  writeFileSync(wrong, `${readFileSync(keyFile, 'utf8').split('\n')[0]}\n${newIdentity().secret}\n`);
  assert.match((await restore(['--check', '--key', wrong, '--place', place])).text, /doesn’t open the backup/);
  writeFileSync(wrong, `${mine.secret}\n`);
  const { code, text } = await restore(['--check', '--key', wrong, '--place', place]);
  assert.equal(code, 1);
  assert.match(text, /doesn’t say who signs/);
  assert.equal((await restore(['--check', '--key', wrong, '--place', place, '--no-signature'])).code, 0);
});

test('a whole site comes back somewhere else, with another DATA_KEY', async () => {
  const before = names().at(-1);
  const dir = mkdtempSync(join(tmpdir(), 'telebey-test-'));
  const DATA_KEY = randomBytes(32).toString('base64');
  const { code, text } = await restore(['--key', keyFile], { cwd: dir, env: { BACKUP_DIR: place, DATA_KEY } });
  assert.equal(code, 0, text);
  assert.match(text, /2 files of Telebey Cloud/);
  assert.match(text, /3 files are back/);
  assert.ok(!existsSync(join(dir, '.data/restore-work')) && !existsSync(join(dir, '.data/restoring')));
  const twice = await restore(['--key', keyFile], { cwd: dir, env: { BACKUP_DIR: place, DATA_KEY } });
  assert.equal(twice.code, 1);
  assert.match(twice.text, /never writes over anything/);

  const back = await openSite({ dir, env: { DATA_KEY, BACKUP_DIR: place } });
  try {
    assert.equal((await back.ask('GET', '/api/telebey/cloud', { as: amal })).status, 401, 'who was signed in has to sign in again');
    const ring = ringOf(dir, DATA_KEY);
    const db = openDb(dir, ring.at(-1));
    const rows = db.prepare('SELECT * FROM telebey_cloud_files ORDER BY name').all();
    assert.deepEqual(rows.map((r) => r.hash).sort(), Object.values(hashes).sort());
    for (const r of rows) assert.deepEqual(openFile(ring, r.storage_name, readFileSync(join(dir, '.data/cloud', ownerFolder(amal.id), r.storage_name))), r.name === 'photo.zip' ? photo : letter);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM telebey_security_events WHERE kind = 'backup.restored' AND target = ?").get(before).n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM telebey_meta WHERE key = 'restored'").get().n, 0);
    db.close();
    assert.deepEqual((await back.ask('GET', media)).bytes, picture);
  } finally {
    await back.close();
  }
});

test('putting it back can be cut off halfway and go on later', async () => {
  const dir = mkdtempSync(join(root, 'half-'));
  const half = join(root, 'half-place');
  cpSync(place, half, { recursive: true });
  const [lost] = files(join(half, 'objects/cloud'));
  renameSync(lost, `${root}/lost`);
  const go = () => restore(['--key', keyFile, '--place', half], { cwd: dir });
  const first = await go();
  assert.equal(first.code, 1);
  assert.match(first.text, /1 file didn’t come back/);
  assert.ok(!existsSync(join(dir, '.data/keyring')), 'the site can’t start yet');
  renameSync(`${root}/lost`, lost);
  const second = await go();
  assert.equal(second.code, 0, second.text);
  assert.ok(existsSync(join(dir, '.data/keyring')));
});

test('files that customers delete leave the next backup, and the older one stays whole', async () => {
  const old = names().at(-1);
  await site.ask('POST', '/api/telebey/cloud/action', { as: amal, body: { action: 'delete', itemType: 'file', hash: hashes['letter.txt'] } });
  const b = await run();
  assert.equal(b.state, 'good', b.why);
  assert.equal(b.objects, 2);
  assert.equal((await check(place, '--from', old)).code, 0);
});

test('a file that is gone from the disk is counted, and the rest is still backed up', async () => {
  rmSync(join(site.dir, '.data/cloud', ownerFolder(amal.id)), { recursive: true });
  // It still is in the place from before, so nothing is lost.
  const b = await run();
  assert.equal(b.state, 'good', b.why);
  assert.equal(b.places[0].missing, 0);
  const { status, json } = await site.upload(amal, 'new.zip', photo);
  assert.equal(status, 201, JSON.stringify(json));
  rmSync(join(site.dir, '.data/cloud', ownerFolder(amal.id)), { recursive: true });
  const c = await run();
  assert.equal(c.state, 'good', c.why);
  assert.equal(c.places[0].missing, 1);
  assert.equal((await check()).code, 0);
});

test('it is noticed when backups disappear, or when the place isn’t there', async () => {
  const [first] = names();
  for (const e of ['age', 'sig']) rmSync(join(place, 'snapshots', `${first}.${e}`), { force: true });
  assert.equal((await run()).state, 'good');
  const db = site.db();
  const last = (kind) => db.prepare('SELECT * FROM telebey_security_events WHERE kind = ? ORDER BY n DESC').get(kind);
  assert.equal(last('backup.gone')?.level, 'critical');
  renameSync(place, `${place}-away`);
  const bad = await run();
  renameSync(`${place}-away`, place);
  assert.equal(bad.state, 'bad');
  assert.match(bad.why, /isn’t there/);
  assert.equal(last('backup.failed').target, bad.name);
  db.close();
});
