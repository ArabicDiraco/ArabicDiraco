import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, createReadStream, createWriteStream, existsSync, fstatSync, fsyncSync, ftruncateSync, mkdirSync, openSync, readdirSync, readSync, renameSync, rmSync, statfsSync, statSync,
  unlinkSync, writeFileSync, writeSync
} from 'node:fs';
import { copyFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { FRONT, lockedSize, lockName, lockPieces, lockWhole, makeFront, newFileKey, openPiece, openPieces, PIECE, placeOf, readFront, type Front } from './cloudLock';
import { all } from './cloudTables';
import { cloudDir } from './places';
import { s3Call, s3From, s3Problem } from './s3';
import { note } from './securityLog';
import { Inside } from './sorry';
import { Broken } from './vault';

/**
 * Where the files of Telebey Cloud are: on our own disk (`.data/cloud`), or in object storage when `TELEBEY_CLOUD_S3_ENDPOINT`, `_BUCKET`,
 * `_ACCESS_KEY` and `_SECRET_KEY` are set. Either way they are locked before they get there, see cloudLock.ts.
 */

const cloudS3 = () => s3From('TELEBEY_CLOUD_S3');

export interface CloudStorageInfo {
  driver: 'local' | 's3';
  location: string;
}

export function getStorageInfo(): CloudStorageInfo {
  const s3 = cloudS3();
  return s3 ? { driver: 's3', location: `${s3.endpoint}/${s3.bucket}` } : { driver: 'local', location: cloudRootDir() };
}

/** The orders are on the same disk, so Cloud leaves room for them. */
const ALWAYS_FREE = 1024 ** 3;

/** What is left on the disk, and whether `bytes` more still fit. Object storage grows by itself. */
export function diskSpace(bytes = 0): { free: number; total: number; fits: boolean } | null {
  if (cloudS3()) return null;
  const { bavail, blocks, bsize } = statfsSync(cloudRootDir());
  const free = bavail * bsize;
  const total = blocks * bsize;
  return { free, total, fits: free - bytes > Math.min(ALWAYS_FREE, total * 0.1) };
}

const folder = (...path: string[]): string => {
  const dir = resolve(cloudDir(), ...path);
  mkdirSync(dir, { recursive: true });
  return dir;
};
const cloudRootDir = () => folder();
const stagingDir = () => folder('_uploads');
/** People have a folder each. Its name says nothing about whose it is. */
const ownerFolder = (ownerId: string) => createHash('sha256').update(ownerId).digest('hex').slice(0, 24);

const isName = (name: string): boolean => /^[\w-]+(\.\w+)*$/.test(name);
function sure(name: string): string {
  if (!isName(name)) throw new Inside('Invalid storage key.');
  return name;
}
const objectPath = (ownerId: string, name: string): string => resolve(folder(ownerFolder(ownerId)), sure(name));
const stagingPath = (uploadId: string): string => resolve(stagingDir(), `${sure(uploadId)}.part`);

/** Where the small picture of a file is kept. */
export const thumbName = (storageName: string): string => `${storageName}.thumb`;

// ─── Reading ────────────────────────────────────────────────────────────────

const told = new Set<string>();
/** Once for each file, because a page asks for it again and again. */
async function damaged(ownerId: string, name: string, why: unknown): Promise<void> {
  const target = `${ownerFolder(ownerId)}/${name}`;
  if (told.has(target)) return;
  if (told.size > 5000) told.clear();
  told.add(target);
  await note('cloud.damaged', { target, details: { why: why instanceof Error ? why.message : String(why) } });
}

/** The bytes as they are stored, up to and including `end`, and how many there are in total. */
async function stored(ownerId: string, name: string, start: number, end: number): Promise<{ total: number; bytes: AsyncIterable<Buffer> } | null> {
  const s3 = cloudS3();
  if (!s3) {
    const path = objectPath(ownerId, name);
    return existsSync(path) ? { total: statSync(path).size, bytes: createReadStream(path, { start, end, highWaterMark: 4 * PIECE }) } : null;
  }
  const res = await s3Call(s3, 'GET', `${ownerFolder(ownerId)}/${sure(name)}`, { headers: { range: `bytes=${start}-${end}` } });
  if (res.status === 404) return null;
  const total = Number(/^bytes \d+-\d+\/(\d+)$/.exec(res.headers.get('content-range') ?? '')?.[1]);
  if (res.status !== 206 || !total || !res.body) throw new Inside(`The storage didn’t give a file (${await s3Problem(res)}).`);
  return { total, bytes: Readable.fromWeb(res.body as WebStream) };
}

async function together(bytes: AsyncIterable<Buffer>): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of bytes) parts.push(part);
  return Buffer.concat(parts);
}

/** Once every older file is locked too, one without a lock was put there by somebody else. */
const onlyLocked = async (): Promise<boolean> => (await all("SELECT 1 FROM telebey_cloud_settings WHERE key = 'locked_with'")).length > 0;

export interface StoredFile {
  size: number;
  /** Null for a file from before the lock. */
  front: Front | null;
  /** What is in it, up to and including `end`. */
  read(start?: number, end?: number): AsyncIterable<Buffer>;
}

/** Null when it is missing, or when it isn't what we once stored. Then it is in the security log. */
export async function openStored(ownerId: string, name: string): Promise<StoredFile | null> {
  if (!isName(name)) return null;
  const first = await stored(ownerId, name, 0, placeOf(1) - 1);
  if (!first) return null;
  const { total } = first;
  const start = await together(first.bytes);
  let front: Front | null;
  try {
    front = readFront(lockName(name), start);
    if (front ? lockedSize(front.size) !== total : await onlyLocked()) throw new Error(front ? 'It was cut short.' : 'It isn’t locked.');
  } catch (err) {
    await damaged(ownerId, name, err);
    return null;
  }

  const more = async (from: number, to: number) => {
    const next = await stored(ownerId, name, from, to);
    if (next?.total !== total) throw new Inside('A file changed while it was read.');
    return next.bytes;
  };
  if (!front) return { size: total, front, read: (from = 0, to = total - 1) => later(() => more(from, to)) };

  const { key, size } = front;
  async function* read(from = 0, to = size - 1): AsyncGenerator<Buffer> {
    if (from > to) return;
    let n = Math.floor(from / PIECE);
    const last = Math.floor(to / PIECE);
    const wanted = (piece: Buffer) => {
      const at = n++ * PIECE;
      return piece.subarray(Math.max(0, from - at), to + 1 - at);
    };
    try {
      if (n === 0) yield wanted(openPiece(key, 0, start.subarray(FRONT)));
      if (n <= last) for await (const piece of openPieces(key, n, await more(placeOf(n), Math.min(placeOf(last + 1), total) - 1))) yield wanted(piece);
    } catch (err) {
      if (err instanceof Broken) await damaged(ownerId, name, err);
      throw err;
    }
  }
  return { size, front, read };
}

async function* later(get: () => Promise<AsyncIterable<Buffer>>): AsyncGenerator<Buffer> {
  yield* await get();
}

/** How big a file really is on our disk. Null when it is missing. In object storage that isn't known without asking. */
export function objectSize(ownerId: string, name: string): number | null | undefined {
  if (cloudS3()) return undefined;
  const path = objectPath(ownerId, name);
  if (!existsSync(path)) return null;
  return onFile(path, 'r', (fd) => {
    try {
      return readFront(lockName(name), readAt(fd, 0, FRONT))?.size ?? fstatSync(fd).size;
    } catch {
      return null;
    }
  });
}

/** A file from its start to its end, or null when it is missing. */
export const streamCloudObject = async (ownerId: string, name: string): Promise<AsyncIterable<Buffer> | null> => (await openStored(ownerId, name))?.read() ?? null;

export async function openCloudObjectResponse(ownerId: string, name: string, baseHeaders: Record<string, string>, range: string | null): Promise<Response | null> {
  const file = await openStored(ownerId, name);
  if (!file) return null;
  const { size } = file;
  const send = (status: number, extra: Record<string, string>, start = 0, end = size - 1) =>
    new Response(Readable.toWeb(Readable.from(file.read(start, end), { objectMode: false })) as ReadableStream, {
      status, headers: { ...baseHeaders, 'accept-ranges': 'bytes', ...extra, 'content-length': String(end - start + 1) }
    });

  const asked = /^bytes=(\d*)-(\d*)$/.exec(range?.trim() ?? '');
  if (!asked || !(asked[1] || asked[2]) || !size) return send(200, {});
  // "-500" is the last 500 bytes, "500-" everything after the first 500.
  const start = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]));
  const end = asked[1] && asked[2] ? Math.min(size - 1, Number(asked[2])) : size - 1;
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}`, 'cache-control': 'no-store' } });
  return send(206, { 'content-range': `bytes ${start}-${end}/${size}` }, start, end);
}

/** What a file is called in a backup. */
export const backupName = (ownerId: string, name: string): string => `cloud/${ownerFolder(ownerId)}/${name}`;

/**
 * For a backup: the file as it is stored, locked and all, to a path on our own disk. What was copied is opened once, so a damaged file
 * doesn't pass for a good one. False when it is missing or damaged.
 */
export async function copyStored(ownerId: string, name: string, to: string): Promise<boolean> {
  const from = await stored(ownerId, name, 0, Number.MAX_SAFE_INTEGER);
  if (!from) return false;
  await pipeline(from.bytes, createWriteStream(to, { mode: 0o600 }));
  try {
    const front = readFront(lockName(name), onFile(to, 'r', (fd) => readAt(fd, 0, FRONT)));
    if (!front) throw new Broken('It isn’t locked.');
    let size = 0;
    for await (const piece of openPieces(front.key, 0, createReadStream(to, { start: FRONT, highWaterMark: 4 * PIECE }))) size += piece.length;
    if (size !== front.size) throw new Broken('It was cut short.');
    return true;
  } catch (err) {
    if (!(err instanceof Broken)) throw err;
    await damaged(ownerId, name, err);
    return false;
  }
}

// ─── Coming in ──────────────────────────────────────────────────────────────

function onFile<T>(path: string, flags: string, job: (fd: number) => T): T {
  const fd = openSync(path, flags, 0o600);
  try {
    return job(fd);
  } finally {
    closeSync(fd);
  }
}

function readAt(fd: number, place: number, length: number): Buffer {
  const bytes = Buffer.alloc(length);
  let got = 0;
  for (let n = 1; got < length && n; got += n) n = readSync(fd, bytes, got, length - got, place + got);
  return bytes.subarray(0, got);
}

function writeAt(fd: number, place: number, bytes: Buffer): void {
  for (let done = 0; done < bytes.length;) done += writeSync(fd, bytes, done, bytes.length - done, place + done);
}

/** How far a file is that is still coming in. What came in is locked from the first byte. */
function look(fd: number, uploadId: string): { key: Buffer; whole: number; tail: Buffer; size: number } {
  const front = readFront(uploadId, readAt(fd, 0, FRONT));
  if (!front) throw new Error('This upload can’t go on. Send the file again.');
  const total = fstatSync(fd).size;
  const whole = Math.floor((total - FRONT) / (placeOf(1) - FRONT));
  let tail: Buffer = Buffer.alloc(0);
  if (total > placeOf(whole)) {
    // The last bit doesn't open when the server stopped while writing it. Then the sender sends that bit again.
    try { tail = openPiece(front.key, whole, readAt(fd, placeOf(whole), total - placeOf(whole))); } catch {}
  }
  return { key: front.key, whole, tail, size: whole * PIECE + tail.length };
}

export function getUploadStagingOffset(uploadId: string): number {
  const path = stagingPath(uploadId);
  return existsSync(path) ? onFile(path, 'r', (fd) => look(fd, uploadId).size) : 0;
}

export function appendUploadChunk(uploadId: string, chunk: Buffer, offset: number): number {
  const path = stagingPath(uploadId);
  if (!existsSync(path)) writeFileSync(path, makeFront(uploadId, newFileKey(), 0), { mode: 0o600 });
  return onFile(path, 'r+', (fd) => {
    const { key, whole, tail, size } = look(fd, uploadId);
    if (offset !== size) throw new Error(`Offset mismatch: expected ${size}, got ${offset}.`);
    const locked = lockPieces(key, whole, tail.length ? Buffer.concat([tail, chunk]) : chunk);
    writeAt(fd, placeOf(whole), locked);
    ftruncateSync(fd, placeOf(whole) + locked.length);
    return size + chunk.length;
  });
}

/** The start of a file that is still coming in. It says what kind of file it really is. */
export function headOfUpload(uploadId: string): Buffer {
  const path = stagingPath(uploadId);
  if (!existsSync(path)) return Buffer.alloc(0);
  return onFile(path, 'r', (fd) => {
    const { key, whole, tail } = look(fd, uploadId);
    return (whole ? openPiece(key, 0, readAt(fd, FRONT, placeOf(1) - FRONT)) : tail).subarray(0, 4096);
  });
}

/** The name in the storage begins with the id of the upload, so the lock stays the right one. */
export const objectNameOf = (uploadId: string, ext: string): string => `${uploadId}${ext ? `.${ext}` : ''}`;

/** All of it is in. Now the front says how long it is, and it gets its place. */
export async function promoteStagingToObject(uploadId: string, ownerId: string, name: string): Promise<number> {
  const path = stagingPath(uploadId);
  if (!existsSync(path) || lockName(name) !== uploadId) throw new Error('Upload data missing on disk.');
  const size = onFile(path, 'r+', (fd) => {
    const { key, size } = look(fd, uploadId);
    writeAt(fd, 0, makeFront(uploadId, key, size));
    // On the disk for real before anybody hears that it is safe.
    fsyncSync(fd);
    return size;
  });
  if (cloudS3()) {
    await put(ownerId, name, await readFile(path));
    deleteUploadStaging(uploadId);
  } else {
    renameSync(path, objectPath(ownerId, name));
  }
  return size;
}

export function deleteUploadStaging(uploadId: string): void {
  try { rmSync(stagingPath(uploadId), { force: true }); } catch {}
}

/** Removes pieces that no upload waits for any more. */
export function sweepStaging(keep: Set<string>, olderThan: number): number {
  let gone = 0;
  for (const name of readdirSync(stagingDir())) {
    const path = resolve(stagingDir(), name);
    if (keep.has(name.replace(/\.part$/, ''))) continue;
    try {
      if (statSync(path).mtimeMs > olderThan) continue;
      unlinkSync(path);
      gone++;
    } catch {}
  }
  return gone;
}

// ─── Saving, copying and removing ───────────────────────────────────────────

/** `locked` goes to its place as it is. */
async function put(ownerId: string, name: string, locked: Buffer): Promise<void> {
  const s3 = cloudS3();
  if (!s3) return writeFileSync(objectPath(ownerId, name), locked, { mode: 0o600, flush: true });
  const res = await s3Call(s3, 'PUT', `${ownerFolder(ownerId)}/${sure(name)}`, { body: locked, headers: { 'content-type': 'application/octet-stream' } });
  if (!res.ok) throw new Inside(`The storage didn’t take a file (${await s3Problem(res)}).`);
}

export const putCloudObject = (ownerId: string, name: string, bytes: Buffer): Promise<void> => put(ownerId, name, lockWhole(lockName(name), bytes));

export async function copyCloudObject(fromOwner: string, from: string, toOwner: string, to: string): Promise<void> {
  const file = await openStored(fromOwner, from);
  if (!file) throw new Error('That file isn’t there any more.');
  if (!file.front || cloudS3()) return putCloudObject(toOwner, to, await together(file.read()));
  // The same locked bytes, with a front for the new name.
  const path = objectPath(toOwner, to);
  await copyFile(objectPath(fromOwner, from), path);
  const front = makeFront(lockName(to), file.front.key, file.size);
  onFile(path, 'r+', (fd) => { writeAt(fd, 0, front); fsyncSync(fd); });
}

async function remove(ownerId: string, name: string): Promise<void> {
  if (!isName(name)) return;
  const s3 = cloudS3();
  if (s3) await s3Call(s3, 'DELETE', `${ownerFolder(ownerId)}/${name}`).catch(() => {});
  else rmSync(objectPath(ownerId, name), { force: true });
}

/** An older version isn't in any list, so it needs no small picture. */
export const deleteThumb = (ownerId: string, storageName: string): Promise<void> => remove(ownerId, thumbName(storageName));

/** With its small picture, if it has one. */
export async function deleteCloudObject(ownerId: string, storageName: string): Promise<void> {
  await remove(ownerId, storageName);
  await deleteThumb(ownerId, storageName);
}

/** Everything of one person at once. In object storage `names` says which files there are. */
export async function deleteOwnerObjects(ownerId: string, names: string[]): Promise<void> {
  if (cloudS3()) for (const name of names) await deleteCloudObject(ownerId, name);
  else rmSync(resolve(cloudDir(), ownerFolder(ownerId)), { recursive: true, force: true });
}

/** Locks a file from before the lock, or puts the newest key of the keyring on it. False when it is missing or damaged. */
export async function lockAgain(ownerId: string, name: string, ring: string): Promise<boolean> {
  const file = await openStored(ownerId, name);
  if (!file) return false;
  if (file.front?.ring === ring) return true;
  if (file.front && !cloudS3()) {
    const front = makeFront(lockName(name), file.front.key, file.size);
    onFile(objectPath(ownerId, name), 'r+', (fd) => { writeAt(fd, 0, front); fsyncSync(fd); });
    return true;
  }
  if (cloudS3()) {
    await putCloudObject(ownerId, name, await together(file.read()));
    return true;
  }
  // Next to it first, so a crash leaves the old one whole.
  const next = resolve(stagingDir(), `${randomUUID()}.part`);
  const key = newFileKey();
  const fd = openSync(next, 'wx', 0o600);
  try {
    writeAt(fd, 0, makeFront(lockName(name), key, file.size));
    let n = 0;
    let rest = Buffer.alloc(0);
    const add = (plain: Buffer) => { writeAt(fd, placeOf(n), lockPieces(key, n, plain)); n += Math.ceil(plain.length / PIECE); };
    for await (const part of file.read()) {
      const have = Buffer.concat([rest, part]);
      const whole = have.length - (have.length % PIECE);
      if (whole) add(have.subarray(0, whole));
      rest = have.subarray(whole);
    }
    if (rest.length) add(rest);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(next, objectPath(ownerId, name));
  return true;
}
