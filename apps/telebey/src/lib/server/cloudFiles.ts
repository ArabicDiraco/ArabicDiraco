import { randomUUID } from 'node:crypto';
import type { Row } from '@libsql/client';
import { makeHash, TABLE, type ItemType } from './cloudAccess';
import { emitCloudEvent } from './cloudEvents';
import { canShow, cleanName, extOf, settle, withExt, type CloudFileType } from './cloudKinds';
import { getCloudSettings, type CloudSettings } from './cloudSettings';
import { deleteCloudObject, deleteThumb, diskSpace, putCloudObject, thumbName } from './cloudStorage';
import { all, flag, now, run, together } from './cloudTables';

/** Files as the rest of Cloud sees them, the space they take, and the one way in which a file is saved. */

export type SharePermission = 'view' | 'edit';

export interface CloudShareEntry {
  id: string;
  sharedWithEmail: string;
  permission: SharePermission;
  createdAt: string;
}

/** The link of a file or folder that opens without signing in. */
export interface CloudLink {
  token: string;
  url: string;
  hasPassword: boolean;
  expiresAt: string | null;
  maxDownloads: number | null;
  used: number;
}

export interface CloudItem {
  id: string;
  hash: string;
  name: string;
  trashed: boolean;
  starred: boolean;
  isShared: boolean;
  permission: 'owner' | SharePermission;
  /** Whose it is, for something that somebody shared with you. */
  from?: string;
  createdAt: string;
  updatedAt: string;
  /** Only for the owner. */
  shares?: CloudShareEntry[];
  link?: CloudLink | null;
}

export interface CloudFolder extends CloudItem {
  parentHash: string;
  itemCount: number;
}

export interface CloudFile extends CloudItem {
  folderHash: string;
  mime: string;
  ext: string;
  fileType: CloudFileType;
  /** How it can be shown on a page, or null when it can only be saved. */
  preview: 'image' | 'video' | 'audio' | 'pdf' | 'text' | null;
  /** Has a small picture for lists. */
  thumb: boolean;
  /** When a photo or video was taken, or when it came in if we don't know. */
  takenAt: string;
  sizeBytes: number;
  downloads: number;
}

export interface CloudSpace {
  /** Files and their older versions. */
  usedBytes: number;
  versionBytes: number;
  trashBytes: number;
  quotaBytes: number;
  maxFileBytes: number;
  percent: number;
  fileCount: number;
  folderCount: number;
  trashCount: number;
}

const previewOf = (mime: string): CloudFile['preview'] =>
  !canShow(mime) ? null : mime === 'application/pdf' ? 'pdf' : mime === 'text/plain' ? 'text' : (mime.split('/')[0] as 'image' | 'video' | 'audio');

const base = (r: Row, permission: CloudItem['permission']): CloudItem => ({
  id: String(r.id),
  hash: String(r.hash),
  name: String(r.name),
  trashed: flag(r.trashed),
  starred: permission === 'owner' && flag(r.starred),
  isShared: permission === 'owner' && flag(r.is_shared),
  permission,
  ...(permission === 'owner' ? {} : { from: String(r.owner_email ?? '') }),
  createdAt: String(r.created_at),
  updatedAt: String(r.updated_at)
});

export const toFolder = (r: Row, permission: CloudItem['permission'] = 'owner', itemCount = 0): CloudFolder => ({
  ...base(r, permission), parentHash: String(r.parent_hash ?? '0'), itemCount
});

export function toFile(r: Row, permission: CloudItem['permission'] = 'owner'): CloudFile {
  const mime = canShow(String(r.mime)) ? String(r.mime) : 'application/octet-stream';
  return {
    ...base(r, permission),
    folderHash: String(r.folder_hash ?? '0'),
    mime,
    ext: String(r.ext ?? ''),
    fileType: String(r.file_type || 'other') as CloudFileType,
    preview: previewOf(mime),
    thumb: Number(r.thumb_bytes ?? 0) > 0,
    takenAt: String(r.taken_at || r.created_at),
    sizeBytes: Number(r.size_bytes ?? 0),
    downloads: Number(r.downloads ?? 0)
  };
}

// ─── Space ──────────────────────────────────────────────────────────────────

export async function getUserSpace(userId: string): Promise<CloudSpace & { comingBytes: number }> {
  const [settings, [r]] = await Promise.all([
    getCloudSettings(),
    all(
      `SELECT
        (SELECT COALESCE(SUM(size_bytes + thumb_bytes), 0) FROM telebey_cloud_files WHERE owner_id = ?1) AS files,
        (SELECT COALESCE(SUM(size_bytes), 0) FROM telebey_cloud_file_versions WHERE owner_id = ?1) AS older,
        (SELECT COALESCE(SUM(total_bytes), 0) FROM telebey_cloud_upload_sessions WHERE owner_id = ?1 AND result = '' AND expires_at > ?2) AS coming,
        (SELECT COALESCE(SUM(size_bytes), 0) FROM telebey_cloud_files WHERE owner_id = ?1 AND trashed = 1) AS trash,
        (SELECT COUNT(*) FROM telebey_cloud_files WHERE owner_id = ?1) AS file_count,
        (SELECT COUNT(*) FROM telebey_cloud_folders WHERE owner_id = ?1 AND trashed = 0) AS folder_count,
        (SELECT COUNT(*) FROM telebey_cloud_files WHERE owner_id = ?1 AND trashed = 1) + (SELECT COUNT(*) FROM telebey_cloud_folders WHERE owner_id = ?1 AND trashed = 1) AS trash_count`,
      [userId, now()]
    )
  ]);
  const usedBytes = Number(r.files) + Number(r.older);
  return {
    usedBytes,
    versionBytes: Number(r.older),
    trashBytes: Number(r.trash),
    comingBytes: Number(r.coming),
    quotaBytes: settings.quotaBytes,
    maxFileBytes: settings.maxFileBytes,
    percent: Math.min(100, Math.round((usedBytes / settings.quotaBytes) * 1000) / 10),
    fileCount: Number(r.file_count),
    folderCount: Number(r.folder_count),
    trashCount: Number(r.trash_count)
  };
}

export const FULL = 'There isn’t enough space left in this Cloud.';

/** Files that are still coming in and older versions take space too. */
export async function needSpace(ownerId: string, bytes: number): Promise<void> {
  const space = await getUserSpace(ownerId);
  if (space.usedBytes + space.comingBytes + bytes > space.quotaBytes) throw new Error(FULL);
  if (diskSpace(bytes)?.fits === false) throw new Error('Our storage is full right now. Try again later.');
}

const lines = new Map<string, Promise<unknown>>();
/** One at a time for each owner, so two uploads at once can't both take the last space. */
export function inLine<T>(ownerId: string, job: () => Promise<T>): Promise<T> {
  const next = (lines.get(ownerId) ?? Promise.resolve()).catch(() => {}).then(job);
  lines.set(ownerId, next);
  const done = () => { if (lines.get(ownerId) === next) lines.delete(ownerId); };
  next.then(done, done);
  return next;
}

// ─── Names ──────────────────────────────────────────────────────────────────

/** The name a file gets, once we know that we take that kind of file. */
export function acceptedName(rawName: string, mime: string, settings: CloudSettings): string {
  const name = withExt(cleanName(rawName, 'file'), mime);
  const ext = extOf(name);
  if (!ext) throw new Error('That file has no kind in its name, such as .jpg or .pdf.');
  if (!settings.allowedExtensions.includes(ext) || settings.blockedExtensions.includes(ext)) throw new Error(`Telebey Cloud doesn’t take .${ext} files.`);
  return name;
}

/** "photo.jpg", or "photo (2).jpg" when that one is already there. */
export async function freeName(ownerId: string, folderHash: string, name: string, type: ItemType = 'file'): Promise<string> {
  const col = type === 'file' ? 'folder_hash' : 'parent_hash';
  const rows = await all(`SELECT name FROM ${TABLE[type]} WHERE owner_id = ? AND ${col} = ? AND trashed = 0`, [ownerId, folderHash]);
  const taken = new Set(rows.map((r) => String(r.name).toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  const ext = type === 'file' ? extOf(name) : '';
  const stem = ext ? name.slice(0, -ext.length - 1) : name;
  for (let n = 2; ; n++) {
    const next = `${stem} (${n})${ext ? `.${ext}` : ''}`;
    if (!taken.has(next.toLowerCase())) return next;
  }
}

/** iPhones give every photo from the camera this name, so the same name doesn't mean the same photo. */
const CAMERA_NAME = /^(?:image|photo|video|capturedvideo|recording|trim|scan)\.\w+$/i;

// ─── Saving ─────────────────────────────────────────────────────────────────

/** Where a file goes and who sends it. */
export interface CloudTarget {
  folderHash: string;
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  actorName: string;
  /** web and sdk: people who may change the folder. phone and request: anybody with the link. */
  source: 'web' | 'sdk' | 'wireless' | 'request' | 'copy';
}
export interface CloudSaved {
  file: CloudFile;
  versioned: boolean;
  versionNum: number;
}

export const objectName = (ext: string): string => `${randomUUID()}${ext ? `.${ext}` : ''}`;
const MOST_VERSIONS = 20;

/** Puts it on the list. When that fails, it doesn't stay behind in the storage either. */
export async function saveCloudFile(p: NewFile): Promise<CloudSaved> {
  try {
    return await save(p);
  } catch (err) {
    await deleteCloudObject(p.ownerId, p.storageName);
    throw err;
  }
}

type NewFile = CloudTarget & { name: string; storageName: string; mime: string; type: CloudFileType; sizeBytes: number; thumb?: Buffer | null; takenAt?: string };

/**
 * The small picture for lists. The page that sends a photo makes it, so the server never has to open a picture itself:
 * programs that open pictures are what burglars like best.
 */
export const THUMB_BYTES = 96 * 1024;
export const isThumb = (bytes: Buffer | null | undefined): bytes is Buffer => !!bytes && bytes.byteLength <= THUMB_BYTES && bytes.subarray(0, 3).toString('hex') === 'ffd8ff';

/** False when it doesn't fit this file, or couldn't be kept. The file itself never depends on it. */
export async function keepThumb(ownerId: string, hash: string, storageName: string, type: string, bytes: Buffer | null | undefined): Promise<boolean> {
  if (!isThumb(bytes) || (type !== 'image' && type !== 'video')) return false;
  try {
    await putCloudObject(ownerId, thumbName(storageName), bytes);
    await run('UPDATE telebey_cloud_files SET thumb_bytes = ? WHERE hash = ? AND storage_name = ?', [bytes.byteLength, hash, storageName]);
    return true;
  } catch (err) {
    console.error('[cloud]', err);
    return false;
  }
}

/**
 * Sending a file again with the same name keeps the old one as an older version. That only goes for people who may change
 * the folder: what strangers send always gets a name of its own. Call it inside `inLine`.
 */
async function save(p: NewFile): Promise<CloudSaved> {
  const at = now();
  const ext = extOf(p.name);
  const own = p.source === 'web' || p.source === 'sdk';
  const [old] = own && !CAMERA_NAME.test(p.name)
    ? await all('SELECT * FROM telebey_cloud_files WHERE owner_id = ? AND folder_hash = ? AND lower(name) = lower(?) AND trashed = 0 LIMIT 1', [p.ownerId, p.folderHash, p.name])
    : [];

  if (old) {
    const hash = String(old.hash);
    const versionNum = (await lastVersion(hash)) + 1;
    await together(
      [
        `INSERT INTO telebey_cloud_file_versions (id, file_hash, owner_id, version_num, storage_name, size_bytes, mime, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [randomUUID(), hash, p.ownerId, versionNum, String(old.storage_name), Number(old.size_bytes), String(old.mime), '', String(old.updated_at)]
      ],
      [
        'UPDATE telebey_cloud_files SET storage_name = ?, mime = ?, ext = ?, file_type = ?, size_bytes = ?, thumb_bytes = 0, taken_at = ?, updated_at = ? WHERE hash = ?',
        [p.storageName, p.mime, ext, p.type, p.sizeBytes, p.takenAt ?? '', at, hash]
      ]
    );
    if (Number(old.thumb_bytes)) await deleteThumb(p.ownerId, String(old.storage_name));
    await keepThumb(p.ownerId, hash, p.storageName, p.type, p.thumb);
    await dropOldVersions(p.ownerId, hash);
    await logCloudActivity(p.ownerId, p.actorName, 'file.version', 'file', hash, String(old.name), String(versionNum + 1));
    emitCloudEvent(p.ownerId, { type: 'file.version', folderHash: p.folderHash, fileHash: hash, fileName: String(old.name), actor: p.actorName });
    const [row] = await all('SELECT * FROM telebey_cloud_files WHERE hash = ?', [hash]);
    return { file: toFile(row), versioned: true, versionNum: versionNum + 1 };
  }

  const name = await freeName(p.ownerId, p.folderHash, p.name);
  const hash = makeHash();
  await run(
    `INSERT INTO telebey_cloud_files (id, hash, folder_hash, name, storage_name, mime, ext, file_type, size_bytes, owner_id, owner_email, owner_name, taken_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [randomUUID(), hash, p.folderHash, name, p.storageName, p.mime, ext, p.type, p.sizeBytes, p.ownerId, p.ownerEmail, p.ownerName, p.takenAt ?? '', at, at]
  );
  await keepThumb(p.ownerId, hash, p.storageName, p.type, p.thumb);
  const event = p.source === 'wireless' ? 'wireless.uploaded' : p.source === 'request' ? 'request.submitted' : 'file.uploaded';
  await logCloudActivity(p.ownerId, p.actorName, p.source === 'copy' ? 'file.copied' : event, 'file', hash, name);
  emitCloudEvent(p.ownerId, { type: event, folderHash: p.folderHash, fileHash: hash, fileName: name, actor: p.actorName });
  const [row] = await all('SELECT * FROM telebey_cloud_files WHERE hash = ?', [hash]);
  return { file: toFile(row), versioned: false, versionNum: 1 };
}

export const EMPTY = 'That file is empty.';
export const tooBig = (settings: CloudSettings): string => `That file is too big. The most is ${Math.floor(settings.maxFileBytes / (1024 * 1024))} MB.`;

/** A whole file in one go. */
export async function saveWholeFile(file: File, to: CloudTarget): Promise<CloudSaved> {
  const settings = await getCloudSettings();
  const name = acceptedName(file.name, file.type, settings);
  if (file.size <= 0) throw new Error(EMPTY);
  if (file.size > settings.maxFileBytes) throw new Error(tooBig(settings));
  const bytes = Buffer.from(await file.arrayBuffer());
  const { mime, type } = settle(name, bytes.subarray(0, 4096));
  return inLine(to.ownerId, async () => {
    await needSpace(to.ownerId, bytes.byteLength);
    const storageName = objectName(extOf(name));
    await putCloudObject(to.ownerId, storageName, bytes);
    return saveCloudFile({ ...to, name, storageName, mime, type, sizeBytes: bytes.byteLength });
  });
}

// ─── Older versions ─────────────────────────────────────────────────────────

/** Numbers only go up, also after the oldest ones are gone. */
export async function lastVersion(hash: string): Promise<number> {
  const [r] = await all('SELECT COALESCE(MAX(version_num), 0) AS n FROM telebey_cloud_file_versions WHERE file_hash = ?', [hash]);
  return Number(r.n);
}

/** Twenty are plenty, and all of them take space. */
async function dropOldVersions(ownerId: string, hash: string): Promise<void> {
  for (const r of await all('SELECT id, storage_name FROM telebey_cloud_file_versions WHERE file_hash = ? ORDER BY version_num DESC LIMIT -1 OFFSET ?', [hash, MOST_VERSIONS])) {
    await deleteCloudObject(ownerId, String(r.storage_name));
    await run('DELETE FROM telebey_cloud_file_versions WHERE id = ?', [String(r.id)]);
  }
}

export async function cleanupFileVersions(ownerId: string, fileHash: string): Promise<void> {
  for (const r of await all('SELECT storage_name FROM telebey_cloud_file_versions WHERE file_hash = ? AND owner_id = ?', [fileHash, ownerId])) {
    await deleteCloudObject(ownerId, String(r.storage_name));
  }
  await run('DELETE FROM telebey_cloud_file_versions WHERE file_hash = ? AND owner_id = ?', [fileHash, ownerId]);
}

// ─── What happened ──────────────────────────────────────────────────────────

export interface CloudActivityEntry {
  id: string;
  actorName: string;
  action: string;
  itemType: string;
  itemHash: string;
  itemName: string;
  details: string;
  createdAt: string;
}

export async function logCloudActivity(ownerId: string, actorName: string, action: string, itemType: string, itemHash: string, itemName: string, details = ''): Promise<void> {
  await run('INSERT INTO telebey_cloud_activity (id, owner_id, actor_name, action, item_type, item_hash, item_name, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    randomUUID(), ownerId, actorName, action, itemType, itemHash, itemName, details, now()
  ]);
}

export async function listCloudActivity(userId: string, itemHash?: string): Promise<CloudActivityEntry[]> {
  const rows = itemHash
    ? await all('SELECT * FROM telebey_cloud_activity WHERE owner_id = ? AND item_hash = ? ORDER BY created_at DESC LIMIT 50', [userId, itemHash])
    : await all('SELECT * FROM telebey_cloud_activity WHERE owner_id = ? ORDER BY created_at DESC LIMIT 80', [userId]);
  return rows.map(toActivity);
}

export const toActivity = (r: Row): CloudActivityEntry => ({
  id: String(r.id), actorName: String(r.actor_name), action: String(r.action), itemType: String(r.item_type), itemHash: String(r.item_hash),
  itemName: String(r.item_name), details: String(r.details), createdAt: String(r.created_at)
});
