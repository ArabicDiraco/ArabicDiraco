import { createHash } from 'node:crypto';
import { closeSync, createReadStream, createWriteStream, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { s3Call, s3From, s3Problem, type BigBody, type S3 } from './s3';

/**
 * Where backups go: a folder (BACKUP_DIR), such as a disk of another machine, and object storage at another provider (BACKUP_S3_ENDPOINT,
 * _BUCKET, _ACCESS_KEY, _SECRET_KEY, _REGION). Both at once is best. What is in there never changes and no name is used twice: a file is
 * added, read and in the end removed.
 */

export interface Place {
  kind: 'folder' | 'storage';
  /** How Admin and the program that puts a backup back call it. */
  name: string;
  /** `until`: nobody can remove or change it before then, not even with the key of the storage. */
  add(name: string, body: BigBody, until?: Date | null): Promise<void>;
  read(name: string): Promise<AsyncIterable<Buffer> | null>;
  /** Everything of which the name starts with `prefix`, and how big it is. */
  list(prefix: string): Promise<Map<string, number>>;
  /** False when the storage doesn't let us. */
  remove(name: string): Promise<boolean>;
  /** Until when it can't be removed, when the storage says so. */
  heldUntil(name: string): Promise<Date | null>;
  hold(name: string, until: Date): Promise<void>;
}

export const hashOf = async (bytes: AsyncIterable<Buffer>): Promise<{ size: number; sha256: string }> => {
  const hash = createHash('sha256');
  let size = 0;
  for await (const part of bytes) {
    hash.update(part);
    size += part.length;
  }
  return { size, sha256: hash.digest('hex') };
};
export const fileBody = async (path: string): Promise<BigBody> => ({ ...(await hashOf(createReadStream(path))), stream: () => createReadStream(path) });

function folder(root: string): Place {
  const at = (name: string) => resolve(root, name);
  // Without this, a disk that isn't connected would fill up the server's own one, and nobody would notice.
  const there = () => { if (!existsSync(root)) throw new Error(`The folder ${root} isn’t there. Is the disk connected?`); };
  return {
    kind: 'folder',
    name: root,
    async add(name, body) {
      there();
      const path = at(name);
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      const next = `${path}.part`;
      rmSync(next, { force: true });
      await pipeline(body.stream(), createWriteStream(next, { mode: 0o400 }));
      const fd = openSync(next, 'r');
      try { fsyncSync(fd); } finally { closeSync(fd); }
      if (statSync(next).size !== body.size) throw new Error(`${name} didn’t get to ${root} whole.`);
      renameSync(next, path);
    },
    read: async (name) => (existsSync(at(name)) ? createReadStream(at(name)) : null),
    async list(prefix) {
      there();
      const base = at(prefix);
      if (!existsSync(base)) return new Map();
      return new Map(readdirSync(base, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.endsWith('.part')).map((f) => {
        const path = resolve(f.parentPath, f.name);
        return [relative(root, path).replaceAll('\\', '/'), statSync(path).size] as const;
      }));
    },
    async remove(name) {
      rmSync(at(name), { force: true });
      return true;
    },
    heldUntil: async () => null,
    hold: async () => undefined
  };
}

const plain = (xml: string): string => xml.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const inXml = (xml: string, tag: string): string => plain(new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1] ?? '');

/**
 * `oldest` is for putting a backup back. When the storage keeps every version of a file, it takes the first one. Somebody who got hold of
 * the server can delete a file or put another one over it, but then the first version is still there.
 */
function storage(s3: S3, oldest = false): Place {
  const no = async (what: string, res: Response) => new Error(`The storage ${s3.bucket} didn’t ${what} (${await s3Problem(res)}).`);
  const versions = new Map<string, string>();

  /** Goes through a list that comes in parts. `each` gets one part, and `next` how to ask for the one after it. */
  async function parts(query: Record<string, string>, each: (xml: string) => void, next: Record<string, string>): Promise<Response | null> {
    for (let more: Record<string, string> = {}; ; ) {
      const res = await s3Call(s3, 'GET', '', { query: { ...query, ...more } });
      if (!res.ok) return res;
      const xml = await res.text();
      each(xml);
      if (inXml(xml, 'IsTruncated') !== 'true') return null;
      more = Object.fromEntries(Object.entries(next).map(([name, tag]) => [name, inXml(xml, tag)]).filter(([, value]) => value));
    }
  }
  async function versionsOf(prefix: string): Promise<Map<string, number> | null> {
    const found = new Map<string, { size: number; at: string }>();
    const bad = await parts({ versions: '', prefix }, (xml) => {
      for (const [, one] of xml.matchAll(/<Version>([\s\S]*?)<\/Version>/g)) {
        const [name, at] = [inXml(one, 'Key'), inXml(one, 'LastModified')];
        // The list begins with the newest.
        if ((found.get(name)?.at ?? '~') < at) continue;
        found.set(name, { size: Number(inXml(one, 'Size')), at });
        versions.set(name, inXml(one, 'VersionId'));
      }
    }, { 'key-marker': 'NextKeyMarker', 'version-id-marker': 'NextVersionIdMarker' });
    return bad ? null : new Map([...found].map(([name, { size }]) => [name, size]));
  }

  return {
    kind: 'storage',
    name: `${new URL(s3.endpoint).host}/${s3.bucket}`,
    async add(name, body, until) {
      const headers: Record<string, string> = until
        ? { 'x-amz-object-lock-mode': 'COMPLIANCE', 'x-amz-object-lock-retain-until-date': until.toISOString(), 'x-amz-checksum-sha256': Buffer.from(body.sha256, 'hex').toString('base64') }
        : {};
      const res = await s3Call(s3, 'PUT', name, { body, headers });
      if (!res.ok) throw await no('take a file', res);
      await res.arrayBuffer();
    },
    async read(name) {
      const version = versions.get(name);
      const res = await s3Call(s3, 'GET', name, { query: version && version !== 'null' ? { versionId: version } : {} });
      if (res.status === 404) return null;
      if (!res.ok || !res.body) throw await no('give a file', res);
      return Readable.fromWeb(res.body as WebStream);
    },
    async list(prefix) {
      // Not every storage keeps versions.
      const all = oldest ? await versionsOf(prefix) : null;
      if (all) return all;
      const found = new Map<string, number>();
      const bad = await parts({ 'list-type': '2', prefix }, (xml) => {
        for (const [, one] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) found.set(inXml(one, 'Key'), Number(inXml(one, 'Size')));
      }, { 'continuation-token': 'NextContinuationToken' });
      if (bad) throw await no('say what is in it', bad);
      return found;
    },
    async remove(name) {
      const res = await s3Call(s3, 'DELETE', name);
      if (res.ok || res.status === 404) { await res.arrayBuffer(); return true; }
      if (res.status === 403) { await res.arrayBuffer(); return false; }
      throw await no('remove a file', res);
    },
    async heldUntil(name) {
      const res = await s3Call(s3, 'HEAD', name);
      const until = Date.parse(res.headers.get('x-amz-object-lock-retain-until-date') ?? '');
      return res.ok && res.headers.get('x-amz-object-lock-mode') === 'COMPLIANCE' && until ? new Date(until) : null;
    },
    async hold(name, until) {
      const body = Buffer.from(`<Retention xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Mode>COMPLIANCE</Mode><RetainUntilDate>${until.toISOString()}</RetainUntilDate></Retention>`);
      const res = await s3Call(s3, 'PUT', name, { body, query: { retention: '' }, headers: { 'content-md5': createHash('md5').update(body).digest('base64') } });
      if (!res.ok) throw await no('keep a file longer', res);
      await res.arrayBuffer();
    }
  };
}

export function backupPlaces({ oldest = false, dir = process.env.BACKUP_DIR?.trim() } = {}): Place[] {
  const s3 = s3From('BACKUP_S3');
  return [...(dir ? [folder(resolve(dir))] : []), ...(s3 ? [storage(s3, oldest)] : [])];
}

// ─── What a backup is called and who made it ────────────────────────────────

/** 2026-12-25T06-00-00Z, so they sort by themselves. */
export const nameOf = (at: Date): string => at.toISOString().replace(/\.\d+Z$/, 'Z').replaceAll(':', '-');
export const timeOf = (name: string): number => Date.parse(name.replace(/T(\d\d)-(\d\d)-(\d\d)Z$/, 'T$1:$2:$3Z'));
const IS_NAME = /^snapshots\/(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ)\.age$/;
/** The names of the backups in a place, the newest first. */
export const snapshotsIn = async (place: Place): Promise<string[]> => [...(await place.list('snapshots/')).keys()].flatMap((k) => IS_NAME.exec(k)?.[1] ?? []).sort().reverse();

/** The first thing in every backup: what else is in it, and which files outside it belong to it. */
export interface BackupList {
  v: 1;
  name: string;
  /** Which key of the keyring opens the database. */
  database: string;
  files: [name: string, size: number, sha256: string][];
  /** Files of customers and of the site. Those are kept once, next to the backups. */
  objects: [name: string, size: number, sha256: string][];
  /** Files that the database knows, but that weren't there or didn't open. */
  absent: string[];
}
/** Which file an object is a copy of. Every copy has a name of its own: `cloud/<whose>/<file>~<something>` or `uploads/<file>~<something>.age`. */
export const fileOf = (object: string): string => object.replace(/~[0-9a-f]{8}(\.age)?$/, '');
export interface Signature {
  size: number;
  sha256: string;
  by: string;
  seal: string;
}
export const signedText = (name: string, s: { size: number; sha256: string }): Buffer => Buffer.from(`telebey backup\n${name}\n${s.size}\n${s.sha256}\n`);
