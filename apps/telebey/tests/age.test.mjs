// The files that backups are made of: our own code against the programs age and tar.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { lockAge, newIdentity, openAge, readIdentities, readRecipient, recipientOf } from '../src/lib/server/age.ts';
import { tar, untar } from '../src/lib/server/tar.ts';

const dir = mkdtempSync(join(tmpdir(), 'telebey-age-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const has = (program) => { try { execFileSync(program, ['--version'], { stdio: 'pipe' }); return true; } catch { return false; } };
const all = async (parts) => { const got = []; for await (const p of parts) got.push(p); return Buffer.concat(got); };
/** In pieces of odd sizes, the way they come off a disk or a network. */
async function* bits(bytes, size = 7777) { for (let i = 0; i < bytes.length; i += size) yield bytes.subarray(i, i + size); }
const { secret, recipient } = newIdentity();
const keys = readIdentities(`# a remark\n${secret}\n`);
const to = [readRecipient(recipient)];
const SIZES = [0, 1, 65535, 65536, 65537, 131072, 300_001];

test('what goes in comes out, whatever its size', async () => {
  assert.equal(recipientOf(keys[0]), recipient);
  for (const size of SIZES) {
    const plain = randomBytes(size);
    const locked = await all(lockAge(to, bits(plain)));
    assert.ok(size < 32 || !locked.includes(plain.subarray(0, 32)));
    assert.deepEqual(await all(openAge(keys, bits(locked, 1000))), plain);
  }
});

test('two keys can both open it, a third can’t', async () => {
  const other = newIdentity();
  const locked = await all(lockAge([...to, readRecipient(other.recipient)], bits(Buffer.from('hello'))));
  for (const s of [secret, other.secret]) assert.equal((await all(openAge(readIdentities(s), bits(locked)))).toString(), 'hello');
  await assert.rejects(all(openAge(readIdentities(newIdentity().secret), bits(locked))), /doesn’t open the backup/);
});

test('one changed, missing or extra byte anywhere is noticed', async () => {
  const locked = await all(lockAge(to, bits(randomBytes(140_000))));
  for (const at of [0, 25, 40, 100, 180, 230, 250, 5000, 66_000, 100_000, locked.length - 1]) {
    const changed = Buffer.from(locked);
    changed[at] ^= 1;
    await assert.rejects(all(openAge(keys, bits(changed))), undefined, `byte ${at}`);
  }
  for (const n of [1, 16, 9000, 74_000]) await assert.rejects(all(openAge(keys, bits(locked.subarray(0, -n)))), undefined, `cut ${n}`);
  await assert.rejects(all(openAge(keys, bits(Buffer.concat([locked, Buffer.from('x')])))));
});

test('a typing mistake in a key is noticed', () => {
  assert.equal(readRecipient(recipient.replace(/.$/, (c) => (c === 'q' ? 'p' : 'q'))), null);
  assert.equal(readRecipient('age1'), null);
  assert.throws(() => readIdentities(secret.slice(0, -1)), /isn’t a key/);
});

test('the program age opens ours, and we open what it makes', { skip: !has('age') && 'age isn’t installed' }, async () => {
  writeFileSync(join(dir, 'key'), `${secret}\n`);
  for (const size of SIZES) {
    const plain = randomBytes(size);
    writeFileSync(join(dir, 'ours.age'), await all(lockAge(to, bits(plain))));
    assert.deepEqual(execFileSync('age', ['-d', '-i', join(dir, 'key'), join(dir, 'ours.age')]), plain);
    writeFileSync(join(dir, 'plain'), plain);
    execFileSync('age', ['-r', recipient, '-o', join(dir, 'theirs.age'), join(dir, 'plain')]);
    assert.deepEqual(await all(openAge(keys, bits(readFileSync(join(dir, 'theirs.age'))))), plain);
    rmSync(join(dir, 'theirs.age'));
  }
});

test('tar reads what we put together, and we read what tar puts together', async () => {
  const files = SIZES.map((size) => ({ name: `part/${size}.bin`, body: randomBytes(size) }));
  const ours = await all(tar(files.map((f) => ({ name: f.name, size: f.body.length, bytes: bits(f.body) }))));
  writeFileSync(join(dir, 'ours.tar'), ours);
  execFileSync('tar', ['-xf', join(dir, 'ours.tar'), '-C', dir]);
  for (const f of files) assert.deepEqual(readFileSync(join(dir, f.name)), f.body);
  execFileSync('tar', ['--format=ustar', '-cf', join(dir, 'theirs.tar'), '-C', dir, ...files.map((f) => f.name)]);
  for (const source of [ours, readFileSync(join(dir, 'theirs.tar'))]) {
    const got = [];
    for await (const f of untar(bits(source, 333))) got.push({ name: f.name, body: await all(f.bytes) });
    assert.deepEqual(got, files);
  }
  await assert.rejects(async () => { for await (const f of untar(bits(ours.subarray(0, 100_000)))) await all(f.bytes); }, /cut short/);
});

test('a file that wants to go somewhere else is refused', async () => {
  const [good] = [await all(tar([{ name: 'xx/yyyyyy', size: 1, bytes: bits(Buffer.from('x')) }]))];
  const bad = Buffer.from(good);
  bad.write('../escape', 0, 'latin1');
  bad.write('        ', 148, 'latin1');
  await assert.rejects(async () => { for await (const f of untar(bits(bad))) await all(f.bytes); }, /isn’t from Telebey/);
});
