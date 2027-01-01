import { randomUUID } from 'node:crypto';
import type { Row } from '@libsql/client';
import { foldersUp, isHash, isUnlocked, makeHash, mayPut, ON_HOLD, onHold, reach, tryPassword, type Person } from './cloudAccess';
import { emitCloudEvent } from './cloudEvents';
import {
  acceptedName, EMPTY, inLine, lastVersion, logCloudActivity, needSpace, saveCloudFile, saveWholeFile, toActivity, tooBig,
  type CloudSaved, type CloudTarget
} from './cloudFiles';
import { extOf, fileHeaders, settle } from './cloudKinds';
import { cloudDoors, getCloudSettings } from './cloudSettings';
import { appendUploadChunk, deleteCloudObject, deleteThumb, deleteUploadStaging, getStorageInfo, getUploadStagingOffset, headOfUpload, objectNameOf, openCloudObjectResponse, promoteStagingToObject } from './cloudStorage';
import { tell } from './cloudStore';
import { all, flag, now, run, together } from './cloudTables';
import { siteUrl } from './authenticSession';
import { TOO_MANY, tooManyBy } from './limit';
import { hashPassword } from './passwords';

/** Telebey Cloud: files in pieces, from a phone with a code, from others with a request, older versions and comments. */

export { listCloudActivity, logCloudActivity, type CloudActivityEntry } from './cloudFiles';

const NO_FILE = 'That file isn’t there any more.';
const line = (text: unknown, max: number) => cleanLine(String(text ?? '')).slice(0, max).trim();
/** One line without signs that can't be seen. */
const cleanLine = (text: string) => text.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();

// ─── Older versions ─────────────────────────────────────────────────────────

export interface CloudFileVersion {
  id: string;
  fileHash: string;
  versionNum: number;
  sizeBytes: number;
  mime: string;
  createdAt: string;
  current: boolean;
}

/** Older versions are for the owner only. Others see the file as it is now. */
async function ownFile(user: Person, hash: string): Promise<Row> {
  const at = await reach('file', hash, { user });
  if (at?.right !== 'owner') throw new Error(NO_FILE);
  return at.row;
}

const oldVersion = async (hash: string, versionId: string): Promise<Row | undefined> =>
  (await all('SELECT * FROM telebey_cloud_file_versions WHERE id = ? AND file_hash = ? LIMIT 1', [versionId, hash]))[0];

export async function listFileVersions(user: Person, fileHash: string): Promise<CloudFileVersion[]> {
  const file = await ownFile(user, fileHash);
  const rows = await all('SELECT * FROM telebey_cloud_file_versions WHERE file_hash = ? ORDER BY version_num DESC', [fileHash]);
  const version = (r: Row, id: string, versionNum: number, createdAt: unknown): CloudFileVersion => ({
    id, fileHash, versionNum, sizeBytes: Number(r.size_bytes), mime: String(r.mime), createdAt: String(createdAt), current: id === 'current'
  });
  return [version(file, 'current', Number(rows[0]?.version_num ?? 0) + 1, file.updated_at), ...rows.map((r) => version(r, String(r.id), Number(r.version_num), r.created_at))];
}

/** Swaps the file with an older one. The file as it was becomes an older version itself, so nothing is lost and no space is needed. */
export async function restoreFileVersion(user: Person, fileHash: string, versionId: string): Promise<{ versionNum: number }> {
  if (await onHold(user.id)) throw new Error(ON_HOLD);
  return inLine(user.id, async () => {
    const file = await ownFile(user, fileHash);
    const old = await oldVersion(fileHash, versionId);
    if (!old) throw new Error('That version isn’t there any more.');
    const versionNum = (await lastVersion(fileHash)) + 1;
    await together(
      [
        `INSERT INTO telebey_cloud_file_versions (id, file_hash, owner_id, version_num, storage_name, size_bytes, mime, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [randomUUID(), fileHash, user.id, versionNum, String(file.storage_name), Number(file.size_bytes), String(file.mime), '', String(file.updated_at)]
      ],
      ['DELETE FROM telebey_cloud_file_versions WHERE id = ?', [versionId]],
      [
        'UPDATE telebey_cloud_files SET storage_name = ?, size_bytes = ?, mime = ?, thumb_bytes = 0, updated_at = ? WHERE hash = ?',
        [String(old.storage_name), Number(old.size_bytes), String(old.mime), now(), fileHash]
      ]
    );
    if (Number(file.thumb_bytes)) await deleteThumb(user.id, String(file.storage_name));
    await logCloudActivity(user.id, user.displayName, 'file.version.restore', 'file', fileHash, String(file.name), String(old.version_num));
    emitCloudEvent(user.id, { type: 'workspace.changed' });
    return { versionNum: versionNum + 1 };
  });
}

export async function deleteFileVersion(user: Person, fileHash: string, versionId: string): Promise<void> {
  await ownFile(user, fileHash);
  const old = await oldVersion(fileHash, versionId);
  if (!old) return;
  await run('DELETE FROM telebey_cloud_file_versions WHERE id = ?', [versionId]);
  await deleteCloudObject(user.id, String(old.storage_name));
  emitCloudEvent(user.id, { type: 'workspace.changed' });
}

export async function streamFileVersion(user: Person, fileHash: string, versionId: string): Promise<Response | null> {
  const file = await ownFile(user, fileHash).catch(() => null);
  const old = file && (await oldVersion(fileHash, versionId));
  if (!file || !old) return null;
  const name = String(file.name);
  const ext = extOf(name);
  const stem = ext ? name.slice(0, -ext.length - 1) : name;
  return openCloudObjectResponse(user.id, String(old.storage_name), fileHeaders(`${stem} (v${Number(old.version_num)})${ext ? `.${ext}` : ''}`, String(old.mime), true), null);
}

// ─── Comments ───────────────────────────────────────────────────────────────

export interface CloudComment {
  id: string;
  authorName: string;
  body: string;
  mine: boolean;
  canDelete: boolean;
  createdAt: string;
}

/** The owner and the people it is shared with. Not visitors with a link. */
async function withComments(user: Person, fileHash: string) {
  const at = await reach('file', fileHash, { user });
  if (!at || at.right === 'link') throw new Error(NO_FILE);
  return at;
}

export async function listFileComments(user: Person, fileHash: string): Promise<CloudComment[]> {
  const at = await withComments(user, fileHash);
  const rows = await all('SELECT * FROM telebey_cloud_comments WHERE file_hash = ? ORDER BY created_at DESC LIMIT 200', [fileHash]);
  return rows.reverse().map((r) => {
    const mine = String(r.author_id) === user.id;
    return { id: String(r.id), authorName: String(r.author_name), body: String(r.body), mine, canDelete: mine || at.right === 'owner', createdAt: String(r.created_at) };
  });
}

export async function addFileComment(user: Person, fileHash: string, rawBody: string): Promise<CloudComment> {
  const body = rawBody.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 1000);
  if (!body) throw new Error('Write something first.');
  if (await onHold(user.id)) throw new Error(ON_HOLD);
  const at = await withComments(user, fileHash);
  if (tooManyBy(user.id, 'cloud comments', 60)) throw new Error(TOO_MANY);
  const id = randomUUID();
  const createdAt = now();
  await run('INSERT INTO telebey_cloud_comments (id, file_hash, author_id, author_name, author_email, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    id, fileHash, user.id, user.displayName, user.email, body, createdAt
  ]);
  const name = String(at.row.name);
  await logCloudActivity(at.ownerId, user.displayName, 'file.comment', 'file', fileHash, name);
  if (at.ownerId !== user.id) await tell({ id: at.ownerId }, user.displayName, 'file', fileHash, `${user.displayName} wrote something about “${name}”.`);
  emitCloudEvent(at.ownerId, { type: 'workspace.changed' });
  return { id, authorName: user.displayName, body, mine: true, canDelete: true, createdAt };
}

export async function deleteFileComment(user: Person, fileHash: string, commentId: string): Promise<void> {
  const at = await withComments(user, fileHash);
  await run(`DELETE FROM telebey_cloud_comments WHERE id = ? AND file_hash = ?${at.right === 'owner' ? '' : ' AND author_id = ?'}`, [
    commentId, fileHash, ...(at.right === 'owner' ? [] : [user.id])
  ]);
}

/** A folder of the person's own that isn't in the trash. '0' is the top. Its name is empty then. */
async function ownFolder(ownerId: string, folderHash: string): Promise<{ hash: string; name: string } | null> {
  if (!folderHash || folderHash === '0') return { hash: '0', name: '' };
  const up = await foldersUp(ownerId, folderHash);
  return up.length && !up.some((r) => flag(r.trashed)) ? { hash: folderHash, name: String(up[0].name) } : null;
}

const minesOnly = async (user: Person, folderHash: string): Promise<string> => {
  const to = await mayPut(user, folderHash);
  if (to.ownerId !== user.id) throw new Error('Pick a folder of your own.');
  return to.folderHash;
};

// ─── Asking others for files ────────────────────────────────────────────────

export interface CloudFileRequest {
  id: string;
  hash: string;
  url: string;
  folderHash: string;
  folderName: string;
  title: string;
  description: string;
  shownName: string;
  hasPassword: boolean;
  deadline: string | null;
  active: boolean;
  /** Why nobody can send anything now, or empty. */
  closed: string;
  uploadsCount: number;
  createdAt: string;
}

const CLOSED = 'This page is closed. Nothing can be sent any more.';
const LATE = 'The last day to send something has passed.';
const NO_REQUEST = 'This page isn’t there any more.';

const closedBecause = (r: Row): string => (!flag(r.active) ? CLOSED : r.deadline && Date.parse(String(r.deadline)) < Date.now() ? LATE : '');
export const requestUrl = (hash: string): string => `${siteUrl()}/cloud/r/${hash}`;

async function toRequest(r: Row): Promise<CloudFileRequest> {
  const folder = await ownFolder(String(r.owner_id), String(r.folder_hash));
  return {
    id: String(r.id), hash: String(r.hash), url: requestUrl(String(r.hash)), folderHash: String(r.folder_hash), folderName: folder?.name ?? '', title: String(r.title),
    description: String(r.description), shownName: String(r.shown_name ?? ''), hasPassword: !!String(r.password_hash), deadline: r.deadline ? String(r.deadline) : null, active: flag(r.active),
    closed: folder ? closedBecause(r) : CLOSED, uploadsCount: Number(r.uploads_count), createdAt: String(r.created_at)
  };
}

export async function listFileRequests(user: Person): Promise<CloudFileRequest[]> {
  return Promise.all((await all('SELECT * FROM telebey_cloud_file_requests WHERE owner_id = ? ORDER BY created_at DESC LIMIT 100', [user.id])).map(toRequest));
}

export async function createFileRequest(
  user: Person,
  input: { title: string; description?: string; shownName?: string; folderHash?: string; password?: string; deadline?: string | null }
): Promise<CloudFileRequest> {
  if (!(await cloudDoors()).requests) throw new Error('Asking for files is turned off right now.');
  const title = line(input.title, 100);
  if (!title) throw new Error('Type what you need, such as “Holiday photos”.');
  const folderHash = await minesOnly(user, input.folderHash ?? '0');
  const password = (input.password ?? '').trim();
  if (password && password.length < 6) throw new Error('Use at least 6 characters for the password.');
  const until = input.deadline ? Date.parse(input.deadline) : null;
  if (until !== null && !(until > Date.now())) throw new Error('Pick a day in the future.');
  const [{ n }] = await all('SELECT COUNT(*) AS n FROM telebey_cloud_file_requests WHERE owner_id = ?', [user.id]);
  if (Number(n) >= 50) throw new Error('You have 50 of these already. Delete one first.');

  const hash = makeHash(12);
  await run(
    `INSERT INTO telebey_cloud_file_requests (id, hash, owner_id, owner_email, owner_name, folder_hash, title, description, shown_name, password_hash, deadline, active, uploads_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`,
    [
      randomUUID(), hash, user.id, user.email, user.displayName, folderHash, title, line(input.description, 400), line(input.shownName, 60),
      password ? await hashPassword(password) : '', until === null ? null : new Date(until).toISOString(), now(), now()
    ]
  );
  await logCloudActivity(user.id, user.displayName, 'request.created', 'request', hash, title);
  return toRequest((await all('SELECT * FROM telebey_cloud_file_requests WHERE hash = ?', [hash]))[0]);
}

export async function toggleFileRequest(user: Person, hash: string, active: boolean): Promise<void> {
  if (active && (await onHold(user.id))) throw new Error(ON_HOLD);
  await run('UPDATE telebey_cloud_file_requests SET active = ?, updated_at = ? WHERE hash = ? AND owner_id = ?', [active ? 1 : 0, now(), hash, user.id]);
}

export async function deleteFileRequest(user: Person, hash: string): Promise<void> {
  await run('DELETE FROM telebey_cloud_file_requests WHERE hash = ? AND owner_id = ?', [hash, user.id]);
}

/** The row, while the page may be shown at all. */
async function openRequest(hash: string): Promise<{ row: Row; folderHash: string } | null> {
  if (!isHash(hash) || !(await cloudDoors()).requests) return null;
  const [row] = await all('SELECT * FROM telebey_cloud_file_requests WHERE hash = ? LIMIT 1', [hash]);
  if (!row || (await onHold(String(row.owner_id)))) return null;
  const folder = await ownFolder(String(row.owner_id), String(row.folder_hash));
  return folder ? { row, folderHash: folder.hash } : null;
}

export type PublicRequest =
  | { state: 'locked' }
  | { state: 'ended'; reason: string }
  | { state: 'open'; title: string; description: string; shownName: string; deadline: string | null; maxFileBytes: number; accept: string };

/** What somebody with the address gets to know. Whose page it is stays private, unless the owner typed a name for it. */
export async function getPublicFileRequest(hash: string, unlock?: string): Promise<PublicRequest | null> {
  const found = await openRequest(hash);
  if (!found) return null;
  const { row } = found;
  const reason = closedBecause(row);
  if (reason) return { state: 'ended', reason };
  const password = String(row.password_hash);
  if (password && !isUnlocked(`request ${hash}`, password, unlock)) return { state: 'locked' };
  return {
    state: 'open', title: String(row.title), description: String(row.description), shownName: String(row.shown_name ?? ''), deadline: row.deadline ? String(row.deadline) : null, ...(await limits())
  };
}

/** What a file may be, for the page to say before anything is sent. */
export async function limits(): Promise<{ maxFileBytes: number; accept: string }> {
  const settings = await getCloudSettings();
  return { maxFileBytes: settings.maxFileBytes, accept: settings.allowedExtensions.filter((e) => !settings.blockedExtensions.includes(e)).map((e) => `.${e}`).join(',') };
}

export async function unlockFileRequest(hash: string, password: string): Promise<string | null> {
  const found = await openRequest(hash);
  const stored = String(found?.row.password_hash ?? '');
  return stored ? tryPassword('telebey_cloud_file_requests', hash, stored, password, `request ${hash}`) : null;
}

/** Where files from this page go. Throws when it is closed or still locked. */
async function requestTarget(hash: string, unlock: string | undefined, sender: string): Promise<CloudTarget> {
  const found = await openRequest(hash);
  if (!found) throw new Error(NO_REQUEST);
  const { row, folderHash } = found;
  const reason = closedBecause(row);
  if (reason) throw new Error(reason);
  const password = String(row.password_hash);
  if (password && !isUnlocked(`request ${hash}`, password, unlock)) throw new Error('Type the password first.');
  return { folderHash, ownerId: String(row.owner_id), ownerEmail: String(row.owner_email), ownerName: String(row.owner_name), actorName: line(sender, 60), source: 'request' };
}

/** Tells the sender only what they sent themselves. */
export interface Sent { name: string; sizeBytes: number }
const sent = ({ file }: CloudSaved): Sent => ({ name: file.name, sizeBytes: file.sizeBytes });

export async function uploadToFileRequest(hash: string, file: File, uploaderName: string, unlock?: string): Promise<Sent> {
  const saved = await saveWholeFile(file, await requestTarget(hash, unlock, uploaderName));
  await countOne('request', hash, saved);
  return sent(saved);
}

async function countOne(source: string, ref: string, saved: CloudSaved): Promise<void> {
  if (source === 'wireless') await run('UPDATE telebey_cloud_wireless_sessions SET uploads_count = uploads_count + 1 WHERE token = ?', [ref]);
  if (source !== 'request') return;
  await run('UPDATE telebey_cloud_file_requests SET uploads_count = uploads_count + 1, updated_at = ? WHERE hash = ?', [now(), ref]);
  const [row] = await all('SELECT title, owner_id FROM telebey_cloud_file_requests WHERE hash = ?', [ref]);
  // One message for a whole batch of photos.
  if (row && !tooManyBy(ref, 'cloud request told', 1, 0.25)) await tell({ id: String(row.owner_id) }, '', 'file', saved.file.hash, `New files came in for “${String(row.title)}”.`);
}

// ─── From a phone, with a code ──────────────────────────────────────────────

export interface CloudWirelessSession {
  id: string;
  token: string;
  url: string;
  folderHash: string;
  folderName: string;
  label: string;
  uploadsCount: number;
  expiresAt: string;
  createdAt: string;
}

const PHONE_ENDED = 'This code has ended. Make a new one on your computer.';
export const phoneUrl = (token: string): string => `${siteUrl()}/cloud/drop/${token}`;

async function toPhone(r: Row): Promise<CloudWirelessSession> {
  const folder = await ownFolder(String(r.owner_id), String(r.folder_hash));
  return {
    id: String(r.id), token: String(r.token), url: phoneUrl(String(r.token)), folderHash: String(r.folder_hash), folderName: folder?.name ?? '', label: String(r.label),
    uploadsCount: Number(r.uploads_count), expiresAt: String(r.expires_at), createdAt: String(r.created_at)
  };
}

export async function createWirelessSession(user: Person, options: { folderHash?: string; label?: string; expiresMinutes?: number } = {}): Promise<CloudWirelessSession> {
  if (!(await cloudDoors()).phone) throw new Error('Sending from a phone is turned off right now.');
  const folderHash = await minesOnly(user, options.folderHash ?? '0');
  if (tooManyBy(user.id, 'cloud phone codes', 40)) throw new Error(TOO_MANY);
  const asked = Math.floor(Number(options.expiresMinutes));
  const minutes = Number.isFinite(asked) ? Math.min(24 * 60, Math.max(5, asked)) : 30;
  const token = makeHash(18);
  await run(
    `INSERT INTO telebey_cloud_wireless_sessions (id, token, owner_id, owner_email, owner_name, folder_hash, label, uploads_count, expires_at, revoked, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?)`,
    [randomUUID(), token, user.id, user.email, user.displayName, folderHash, line(options.label, 60), new Date(Date.now() + minutes * 60_000).toISOString(), now()]
  );
  return toPhone((await all('SELECT * FROM telebey_cloud_wireless_sessions WHERE token = ?', [token]))[0]);
}

export async function listWirelessSessions(user: Person): Promise<CloudWirelessSession[]> {
  const rows = await all('SELECT * FROM telebey_cloud_wireless_sessions WHERE owner_id = ? AND revoked = 0 AND expires_at > ? ORDER BY created_at DESC LIMIT 20', [user.id, now()]);
  return Promise.all(rows.map(toPhone));
}

export async function revokeWirelessSession(user: Person, tokenOrId: string): Promise<void> {
  await run('UPDATE telebey_cloud_wireless_sessions SET revoked = 1 WHERE owner_id = ?1 AND (id = ?2 OR token = ?2)', [user.id, tokenOrId]);
}

/** Every phone at once, for somebody who signs out everywhere. */
export async function stopPhones(userId: string): Promise<void> {
  await run('UPDATE telebey_cloud_wireless_sessions SET revoked = 1 WHERE owner_id = ? AND revoked = 0', [userId]);
}

/** `started`: a file that was already on its way may finish after the time is up. Not after the owner stopped the code. */
async function openPhone(token: string, started = false): Promise<{ row: Row; folder: { hash: string; name: string } } | null> {
  if (!isHash(token) || !(await cloudDoors()).phone) return null;
  const [row] = await all('SELECT * FROM telebey_cloud_wireless_sessions WHERE token = ? AND revoked = 0 LIMIT 1', [token]);
  if (!row || (!started && Date.parse(String(row.expires_at)) <= Date.now()) || (await onHold(String(row.owner_id)))) return null;
  const folder = await ownFolder(String(row.owner_id), String(row.folder_hash));
  return folder ? { row, folder } : null;
}

export interface PublicPhone { folderName: string; label: string; expiresAt: string; maxFileBytes: number; accept: string }

export async function getWirelessSessionByToken(token: string): Promise<PublicPhone | null> {
  const found = await openPhone(token);
  return found && { folderName: found.folder.name, label: String(found.row.label), expiresAt: String(found.row.expires_at), ...(await limits()) };
}

async function phoneTarget(token: string, device: string, started = false): Promise<CloudTarget> {
  const found = await openPhone(token, started);
  if (!found) throw new Error(PHONE_ENDED);
  const { row, folder } = found;
  return { folderHash: folder.hash, ownerId: String(row.owner_id), ownerEmail: String(row.owner_email), ownerName: String(row.owner_name), actorName: line(device, 60), source: 'wireless' };
}

export async function uploadViaWirelessToken(token: string, file: File, device = ''): Promise<Sent> {
  const saved = await saveWholeFile(file, await phoneTarget(token, device));
  await countOne('wireless', token, saved);
  return sent(saved);
}

// ─── Files in pieces ────────────────────────────────────────────────────────

/** How a sender shows who they are. Every piece shows it again. */
export interface Sender {
  user?: Person | null;
  /** The user came with a key for programs. */
  sdk?: boolean;
  phone?: string;
  request?: string;
  unlock?: string;
}

export interface ResumableUploadSession {
  uploadId: string;
  chunkSize: number;
  uploadedBytes: number;
  totalBytes: number;
  expiresAt: string;
}

/** The site, the app and the SDK send this much at a time. */
const PIECE = 1024 * 1024;
/** A file waits this long for its next piece. What strangers start waits less long, because it holds somebody else's space. */
const WAITS = { own: 2 * 60 * 60_000, stranger: 30 * 60_000 };
const MOST_OPEN = { own: 60, stranger: 25 };

export const NO_UPLOAD = 'This upload isn’t there any more. Send the file again.';
export const OFFSET = 'Offset mismatch';

const isStranger = (source: string) => source === 'wireless' || source === 'request';
const deadline = (source: string) => new Date(Date.now() + (isStranger(source) ? WAITS.stranger : WAITS.own)).toISOString();

async function targetOf(sender: Sender, folderHash: string, actorName: string, started = false): Promise<{ to: CloudTarget; actorId: string; ref: string }> {
  if (sender.phone) return { to: await phoneTarget(sender.phone, actorName, started), actorId: '', ref: sender.phone };
  if (sender.request) return { to: await requestTarget(sender.request, sender.unlock, actorName), actorId: '', ref: sender.request };
  if (!sender.user) throw new Error('Sign in first.');
  const to = await mayPut(sender.user, folderHash);
  return { to: { ...to, actorName: sender.user.displayName, source: sender.sdk ? 'sdk' : 'web' }, actorId: sender.user.id, ref: '' };
}

/** When a photo was taken, if the phone says something that can be true. */
function takenAt(ms: number | undefined): string {
  return ms && ms > Date.UTC(1990, 0) && ms < Date.now() + 36 * 60 * 60_000 ? new Date(ms).toISOString() : '';
}

export async function initResumableUpload(
  sender: Sender,
  file: { name: string; mime: string; bytes: number; folderHash: string; actorName: string; lastModified?: number }
): Promise<ResumableUploadSession> {
  const settings = await getCloudSettings();
  const { to, actorId, ref } = await targetOf(sender, file.folderHash, file.actorName);
  const name = acceptedName(file.name, file.mime, settings);
  if (!Number.isSafeInteger(file.bytes) || file.bytes <= 0) throw new Error(EMPTY);
  if (file.bytes > settings.maxFileBytes) throw new Error(tooBig(settings));
  const stranger = isStranger(to.source);
  // Somebody's own phone can hold a lot of photos.
  if (stranger && tooManyBy(ref, 'cloud files', to.source === 'wireless' ? 2000 : 500)) throw new Error(TOO_MANY);

  return inLine(to.ownerId, async () => {
    const [{ n }] = await all("SELECT COUNT(*) AS n FROM telebey_cloud_upload_sessions WHERE owner_id = ? AND source_ref = ? AND result = '' AND expires_at > ?", [to.ownerId, ref, now()]);
    if (Number(n) >= (stranger ? MOST_OPEN.stranger : MOST_OPEN.own)) throw new Error('Too many files are on their way at once. Wait until some are done.');
    await needSpace(to.ownerId, file.bytes);
    const uploadId = randomUUID();
    const expiresAt = deadline(to.source);
    await run(
      `INSERT INTO telebey_cloud_upload_sessions (id, owner_id, owner_email, owner_name, folder_hash, file_name, mime, ext, total_bytes, uploaded_bytes, source, source_ref, actor_id, actor_name, taken_at, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
      [uploadId, to.ownerId, to.ownerEmail, to.ownerName, to.folderHash, name, extOf(name), file.bytes, to.source, ref, actorId, to.actorName, takenAt(file.lastModified), expiresAt, now()]
    );
    return { uploadId, chunkSize: PIECE, uploadedBytes: 0, totalBytes: file.bytes, expiresAt };
  });
}

/** The upload, when it was this sender who started it. */
export async function findUpload(uploadId: string, sender: Sender): Promise<Row | null> {
  const [r] = await all('SELECT * FROM telebey_cloud_upload_sessions WHERE id = ? AND expires_at > ? LIMIT 1', [uploadId, now()]);
  if (!r) return null;
  const source = String(r.source);
  const ref = String(r.source_ref);
  if (source === 'wireless') return sender.phone === ref ? r : null;
  if (source === 'request') return sender.request === ref ? r : null;
  return sender.user && sender.user.id === String(r.actor_id) ? r : null;
}

export const uploadStatus = (r: Row): ResumableUploadSession & { fileName: string } => {
  const totalBytes = Number(r.total_bytes);
  return {
    uploadId: String(r.id), fileName: String(r.file_name), chunkSize: PIECE, totalBytes, expiresAt: String(r.expires_at),
    uploadedBytes: String(r.result) ? totalBytes : getUploadStagingOffset(String(r.id))
  };
};

export async function patchResumableChunk(r: Row, sender: Sender, piece: Buffer, offset: number): Promise<{ uploadedBytes: number; totalBytes: number }> {
  const uploadId = String(r.id);
  const source = String(r.source);
  const totalBytes = Number(r.total_bytes);
  if (String(r.result)) return { uploadedBytes: totalBytes, totalBytes };
  if (offset + piece.byteLength > totalBytes) throw new Error('This piece doesn’t belong to that file.');
  // Looks at the door again with every piece, so a stopped code or a closed page ends it at once.
  await targetOf(sender, String(r.folder_hash), String(r.actor_name), true);
  if (offset === 0) await refuseDanger(uploadId, String(r.file_name), piece.subarray(0, 4096));
  const uploadedBytes = appendUploadChunk(uploadId, piece, offset);
  await run('UPDATE telebey_cloud_upload_sessions SET uploaded_bytes = ?, expires_at = ? WHERE id = ?', [uploadedBytes, deadline(source), uploadId]);
  return { uploadedBytes, totalBytes };
}

/** Says no to a program with the first piece, before the rest is sent for nothing. */
async function refuseDanger(uploadId: string, name: string, head: Buffer) {
  try {
    return settle(name, head);
  } catch (err) {
    await abortResumableUpload(uploadId);
    throw err;
  }
}

/** Asking twice gives the same answer, because a phone can lose the first one on the way. */
export async function completeResumableUpload(found: Row, sender: Sender, thumb: Buffer | null = null): Promise<CloudSaved | { file: Sent; versioned: false; versionNum: 1 }> {
  const uploadId = String(found.id);
  return inLine(String(found.owner_id), async () => {
    const [r] = await all('SELECT * FROM telebey_cloud_upload_sessions WHERE id = ?', [uploadId]);
    if (!r) throw new Error(NO_UPLOAD);
    if (String(r.result)) return JSON.parse(String(r.result));
    const totalBytes = Number(r.total_bytes);
    if (getUploadStagingOffset(uploadId) !== totalBytes) throw new Error('Part of the file is still missing.');
    const { to } = await targetOf(sender, String(r.folder_hash), String(r.actor_name), true);
    const name = String(r.file_name);
    const { mime, type } = await refuseDanger(uploadId, name, headOfUpload(uploadId));
    const storageName = objectNameOf(uploadId, extOf(name));
    await promoteStagingToObject(uploadId, to.ownerId, storageName);
    const saved = await saveCloudFile({ ...to, name, storageName, mime, type, sizeBytes: totalBytes, thumb, takenAt: String(r.taken_at) });
    const own = to.ownerId === sender.user?.id;
    const result = isStranger(to.source)
      ? { file: sent(saved), versioned: false as const, versionNum: 1 as const }
      : { ...saved, file: own ? saved.file : { ...saved.file, permission: 'edit' as const, from: to.ownerEmail, starred: false, isShared: false } };
    await run('UPDATE telebey_cloud_upload_sessions SET result = ?, uploaded_bytes = total_bytes, expires_at = ? WHERE id = ?', [JSON.stringify(result), deadline(to.source), uploadId]);
    await countOne(to.source, String(r.source_ref), saved);
    return result;
  });
}

export async function abortResumableUpload(uploadId: string): Promise<void> {
  deleteUploadStaging(uploadId);
  await run("DELETE FROM telebey_cloud_upload_sessions WHERE id = ? AND result = ''", [uploadId]);
}

// ─── Admin ──────────────────────────────────────────────────────────────────

export async function getCloudDropboxAdminExtras() {
  const [[counts], activity] = await Promise.all([
    all(
      `SELECT
        (SELECT COUNT(*) FROM telebey_cloud_file_requests WHERE active = 1) AS requests,
        (SELECT COUNT(*) FROM telebey_cloud_wireless_sessions WHERE revoked = 0 AND expires_at > ?1) AS phones,
        (SELECT COUNT(*) FROM telebey_cloud_file_versions) AS versions,
        (SELECT COUNT(*) FROM telebey_cloud_upload_sessions WHERE result = '' AND expires_at > ?1) AS coming`,
      [now()]
    ),
    all('SELECT * FROM telebey_cloud_activity ORDER BY created_at DESC LIMIT 40')
  ]);
  return {
    storage: getStorageInfo(),
    activeFileRequests: Number(counts.requests),
    activeWirelessSessions: Number(counts.phones),
    storedVersions: Number(counts.versions),
    openUploads: Number(counts.coming),
    recentActivity: activity.map(toActivity)
  };
}
