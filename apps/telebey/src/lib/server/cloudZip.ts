import { Readable } from 'node:stream';
import { crc32 } from 'node:zlib';
import type { Row } from '@libsql/client';
import { reach, takeOne, type Visitor } from './cloudAccess';
import { cleanName, disposition, extOf } from './cloudKinds';
import { objectSize, streamCloudObject } from './cloudStorage';
import { all } from './cloudTables';

/** Several files and folders as one ZIP. It goes out while it is made, so a big one takes no memory. */

const MOST_BYTES = 2 * 1024 ** 3;
const MOST_FILES = 5000;
const TOO_MUCH = 'That is too much for one ZIP. Pick fewer things.';
const NOTHING = 'There is nothing in it to download.';
const GONE = 'That isn’t there any more, or it isn’t shared with you.';

interface Entry {
  path: Buffer;
  size: number;
  at: Date;
  /** Null for a folder. */
  from: { ownerId: string; storageName: string } | null;
}

export async function cloudZip(visitor: Visitor, want: { files: string[]; folders: string[] }): Promise<Response> {
  if (want.files.length + want.folders.length > 500) throw new Error(TOO_MUCH);
  const entries: Entry[] = [];
  const names = new Set<string>();
  let total = 0;

  const unique = (folder: string, raw: unknown, isFile: boolean): string => {
    const name = cleanName(String(raw));
    const ext = isFile ? extOf(name) : '';
    const stem = ext ? name.slice(0, -ext.length - 1) : name;
    let path = folder + name;
    for (let n = 2; names.has(path.toLowerCase()); n++) path = `${folder}${stem} (${n})${ext ? `.${ext}` : ''}`;
    names.add(path.toLowerCase());
    return path;
  };
  const addFile = (folder: string, r: Row) => {
    const from = { ownerId: String(r.owner_id), storageName: String(r.storage_name) };
    const real = objectSize(from.ownerId, from.storageName);
    if (real === null) return;
    const size = real ?? Number(r.size_bytes);
    total += size;
    if (total > MOST_BYTES || entries.length >= MOST_FILES) throw new Error(TOO_MUCH);
    entries.push({ path: Buffer.from(unique(folder, r.name, true)), size, at: new Date(String(r.updated_at)), from });
  };
  const addFolder = async (inside: string, r: Row, depth = 0): Promise<void> => {
    if (depth > 60 || entries.length >= MOST_FILES) throw new Error(TOO_MUCH);
    const path = `${unique(inside, r.name, false)}/`;
    entries.push({ path: Buffer.from(path), size: 0, at: new Date(String(r.updated_at)), from: null });
    const args = [String(r.owner_id), String(r.hash)];
    for (const f of await all('SELECT * FROM telebey_cloud_files WHERE owner_id = ? AND folder_hash = ? AND trashed = 0 ORDER BY name', args)) addFile(path, f);
    for (const f of await all('SELECT * FROM telebey_cloud_folders WHERE owner_id = ? AND parent_hash = ? AND trashed = 0 ORDER BY name', args)) await addFolder(path, f, depth + 1);
  };

  const found = [];
  for (const hash of want.folders) found.push(await reach('folder', hash, visitor));
  for (const hash of want.files) found.push(await reach('file', hash, visitor));
  if (!found.length) throw new Error(NOTHING);
  for (const at of found) {
    if (!at || Number(at.row.trashed)) throw new Error(GONE);
    if (at.type === 'folder') await addFolder('', at.row);
    else addFile('', at.row);
  }
  if (!entries.some((e) => e.from)) throw new Error(NOTHING);
  const link = found.find((at) => at?.link)?.link;
  if (link && !(await takeOne(link))) throw new Error(GONE);

  const title = found.length === 1 ? cleanName(String(found[0]!.row.name)) : 'Telebey Cloud';
  const bytes = entries.reduce((sum, e) => sum + 30 + 46 + 2 * e.path.length + e.size, 22);
  return new Response(Readable.toWeb(Readable.from(parts(entries))) as ReadableStream, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': disposition(`${title}.zip`),
      'content-length': String(bytes),
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store'
    }
  });
}

async function* parts(entries: Entry[]): AsyncGenerator<Buffer> {
  const list: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    // The checksum goes in front of the file, so it is read twice. Some programs can't open a ZIP that has it behind.
    let sum = 0;
    if (e.from) for await (const part of await open(e)) sum = crc32(part, sum);
    const about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0);
    about.writeUInt16LE(0x0800, 2); // names are UTF-8
    about.writeUInt16LE(0, 4); // as it is: photos and videos are already small
    about.writeUInt16LE((e.at.getUTCHours() << 11) | (e.at.getUTCMinutes() << 5) | (e.at.getUTCSeconds() >> 1), 6);
    about.writeUInt16LE((Math.max(0, e.at.getUTCFullYear() - 1980) << 9) | ((e.at.getUTCMonth() + 1) << 5) | e.at.getUTCDate(), 8);
    about.writeUInt32LE(sum, 10);
    about.writeUInt32LE(e.size, 14);
    about.writeUInt32LE(e.size, 18);
    about.writeUInt16LE(e.path.length, 22);

    yield Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), about, e.path]);
    if (e.from) {
      let sent = 0;
      for await (const part of await open(e)) {
        sent += part.length;
        yield part;
      }
      if (sent !== e.size) throw new Error('A file changed while the ZIP was made.');
    }

    const place = Buffer.alloc(14);
    place.writeUInt32LE(e.from ? 0 : 0x10, 6); // says that it is a folder
    place.writeUInt32LE(offset, 10);
    list.push(Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 0]), about, place, e.path);
    offset += 30 + e.path.length + e.size;
  }
  const all = Buffer.concat(list);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(entries.length, 4);
  end.writeUInt16LE(entries.length, 6);
  end.writeUInt32LE(all.length, 8);
  end.writeUInt32LE(offset, 12);
  yield Buffer.concat([all, Buffer.from('PK\x05\x06', 'latin1'), end]);
}

async function open(e: Entry): Promise<AsyncIterable<Buffer>> {
  const stream = await streamCloudObject(e.from!.ownerId, e.from!.storageName);
  if (!stream) throw new Error('A file is missing.');
  return stream as AsyncIterable<Buffer>;
}
