import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { InValue, Row } from '@libsql/client';
import {
  foldersUp, findLink, isHash, mailOf, makeHash, mayPut, ON_HOLD, onHold, reach, TABLE, takeOne, unlockLink,
  type ItemType, type Person, type Reach, type Visitor
} from './cloudAccess';
import { emitCloudEvent } from './cloudEvents';
import {
  cleanupFileVersions, freeName, getUserSpace, inLine, keepThumb, logCloudActivity, needSpace, objectName, saveCloudFile, saveWholeFile, toFile, toFolder,
  type CloudFile, type CloudFolder, type CloudItem, type CloudLink, type SharePermission
} from './cloudFiles';
import { cleanName, extOf, fileHeaders, type CloudFileType } from './cloudKinds';
import { mailShare } from './cloudMail';
import { cloudDoors, getCloudSettings } from './cloudSettings';
import { copyCloudObject, deleteCloudObject, diskSpace, openCloudObjectResponse, thumbName } from './cloudStorage';
import { all, flag, now, run, together } from './cloudTables';
import { siteUrl } from './authenticSession';
import { TOO_MANY, tooManyBy } from './limit';
import { isSure } from './ownEmail';
import { hashPassword } from './passwords';
import { logAudit } from './telebeyStore';

/** Telebey Cloud: folders, files, sharing and Admin. Who may do what is decided in cloudAccess.ts. */

export { getCloudSettings, updateCloudSettings, type CloudDoors, type CloudSettings } from './cloudSettings';
export { getUserSpace, type CloudFile, type CloudFolder, type CloudLink, type CloudShareEntry, type CloudSpace, type SharePermission } from './cloudFiles';
export { cleanName, type CloudFileType } from './cloudKinds';
export type CloudUser = Person;
/** `mine`: what you share with others. `big`: what takes the most space. */
export type CloudView = 'all' | 'photos' | 'recent' | 'big' | 'starred' | 'shared' | 'mine' | 'trash';
export type CloudSort = 'date_desc' | 'name_asc' | 'name_desc' | 'size_desc' | 'size_asc';
export interface CloudFolderNode { hash: string; parentHash: string; name: string }
export interface CloudBreadcrumb { hash: string; name: string }

const GONE = 'That isn’t there any more, or it isn’t shared with you.';
const CONFIRM_FIRST = 'Confirm your email address first, under Settings. Then people know that it’s really from you. Or make a link and send it yourself.';

/** Without a language, so everybody lands on the page in their own. */
export const linkUrl = (token: string): string => `${siteUrl()}/cloud/s/${token}`;

// ─── What is in it ──────────────────────────────────────────────────────────

/** Folders in the trash and everything inside them. */
const GONE_FOLDERS = `WITH RECURSIVE gone(hash) AS (
    SELECT hash FROM telebey_cloud_folders WHERE owner_id = ?1 AND trashed = 1
    UNION SELECT f.hash FROM telebey_cloud_folders f JOIN gone ON f.parent_hash = gone.hash WHERE f.owner_id = ?1
  )`;
const ORDER: Record<CloudSort, string> = {
  date_desc: 'updated_at DESC', name_asc: 'name COLLATE NOCASE ASC', name_desc: 'name COLLATE NOCASE DESC', size_desc: 'size_bytes DESC', size_asc: 'size_bytes ASC'
};
const PER_PAGE = 300;

export async function listFolderTree(userId: string): Promise<CloudFolderNode[]> {
  const rows = await all(`${GONE_FOLDERS} SELECT hash, parent_hash, name FROM telebey_cloud_folders WHERE owner_id = ?1 AND hash NOT IN (SELECT hash FROM gone) ORDER BY name COLLATE NOCASE`, [userId]);
  return rows.map((r) => ({ hash: String(r.hash), parentHash: String(r.parent_hash), name: String(r.name) }));
}

async function countItems(folders: CloudFolder[]): Promise<void> {
  if (!folders.length) return;
  const marks = folders.map(() => '?').join(', ');
  const hashes = folders.map((f) => f.hash);
  const rows = await all(
    `SELECT folder_hash AS h, COUNT(*) AS n FROM telebey_cloud_files WHERE trashed = 0 AND folder_hash IN (${marks}) GROUP BY folder_hash
     UNION ALL SELECT parent_hash AS h, COUNT(*) AS n FROM telebey_cloud_folders WHERE trashed = 0 AND parent_hash IN (${marks}) GROUP BY parent_hash`,
    [...hashes, ...hashes]
  );
  for (const f of folders) f.itemCount = rows.filter((r) => String(r.h) === f.hash).reduce((sum, r) => sum + Number(r.n), 0);
}

/** For the owner: who has it, and the link. */
async function addSharing(ownerId: string, items: { type: ItemType; item: CloudFile | CloudFolder; row: Row }[]): Promise<void> {
  if (!items.length) return;
  const [people, rules] = await Promise.all([
    all('SELECT * FROM telebey_cloud_shares WHERE owner_id = ? ORDER BY created_at', [ownerId]),
    all(
      `SELECT r.* FROM telebey_cloud_share_rules r WHERE r.token != '' AND (
        (r.item_type = 'file' AND EXISTS (SELECT 1 FROM telebey_cloud_files f WHERE f.hash = r.item_hash AND f.owner_id = ?1 AND f.public_enabled = 1)) OR
        (r.item_type = 'folder' AND EXISTS (SELECT 1 FROM telebey_cloud_folders f WHERE f.hash = r.item_hash AND f.owner_id = ?1 AND f.public_enabled = 1)))`,
      [ownerId]
    )
  ]);
  for (const { type, item, row } of items) {
    item.shares = people.filter((p) => p.item_type === type && String(p.item_hash) === item.hash).map((p) => ({
      id: String(p.id), sharedWithEmail: String(p.shared_with_email), permission: p.permission === 'edit' ? 'edit' : 'view', createdAt: String(p.created_at)
    }));
    const rule = rules.find((r) => r.item_type === type && String(r.item_hash) === item.hash);
    item.link = rule ? toLink(rule, row) : null;
    item.isShared = !!item.link || item.shares.length > 0;
  }
}

const toLink = (rule: Row, item: Row): CloudLink => ({
  token: String(rule.token),
  url: linkUrl(String(rule.token)),
  hasPassword: !!String(item.password_hash ?? ''),
  expiresAt: rule.expires_at ? String(rule.expires_at) : null,
  maxDownloads: rule.max_downloads === null ? null : Number(rule.max_downloads),
  used: Number(rule.used ?? 0)
});

const TYPES: Record<string, string[]> = { image: ['image'], media: ['video', 'audio'], video: ['video'], audio: ['audio'], document: ['document'], archive: ['archive'], code: ['code'], other: ['other'] };

/** What every page of Cloud shows around the list. */
export async function cloudFrame(user: CloudUser) {
  const [space, tree, hold] = await Promise.all([getUserSpace(user.id), listFolderTree(user.id), onHold(user.id)]);
  return { space, tree, onHold: hold };
}

export async function listCloudWorkspace(
  user: CloudUser,
  options: { view?: CloudView; folderHash?: string; q?: string; type?: string; sort?: CloudSort; pages?: number; page?: number } = {}
) {
  const { view = 'all', sort = 'date_desc' } = options;
  const q = (options.q ?? '').trim().slice(0, 100);
  const kinds = view === 'photos' ? ['image', 'video'] : (TYPES[options.type ?? ''] ?? null);
  // The site asks for so many `pages` from the first one on, so a list that is refreshed stays as long as it was. Programs ask for one `page`.
  const pages = Math.min(40, Math.max(1, Math.floor(Number(options.pages) || 1)));
  const page = Math.max(0, Math.floor(Number(options.page) || 0));
  const most = PER_PAGE * pages;
  const frame = await cloudFrame(user);
  const { tree, onHold: hold } = frame;

  let folderHash = isHash(options.folderHash) ? options.folderHash : '0';
  let breadcrumbs: CloudBreadcrumb[] = [];
  /** The shared folder you are in, and what you may do there. */
  let inside: { hash: string; name: string; from: string; permission: SharePermission } | null = null;
  /** The folder you are in. */
  let here: CloudFolder | null = null;
  let folderRows: Row[] = [];
  let fileRows: Row[] = [];
  let permission: CloudItem['permission'] = 'owner';

  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const named = q ? " AND name LIKE ?9 ESCAPE '\\'" : '';
  const typed = kinds ? ` AND file_type IN (${kinds.map((k) => `'${k}'`).join(', ')})` : '';
  const order = ORDER[sort] ?? ORDER.date_desc;
  const folderOrder = sort === 'name_desc' || sort === 'date_desc' ? order : ORDER.name_asc;
  /** The words that somebody searches for always have number 9. */
  const asked = (args: InValue[]): InValue[] => (q ? [...args, ...Array<InValue>(8 - args.length).fill(null), like] : args);
  const folders = async (where: string, args: InValue[]) =>
    kinds || page ? [] : all(`${GONE_FOLDERS} SELECT * FROM telebey_cloud_folders WHERE ${where}${named} ORDER BY ${folderOrder} LIMIT 1000`, asked(args));
  const files = async (where: string, args: InValue[], by = order, limit = most + 1) =>
    all(`${GONE_FOLDERS} SELECT * FROM telebey_cloud_files WHERE ${where}${named}${typed} ORDER BY ${by} LIMIT ${limit} OFFSET ${page * PER_PAGE}`, asked(args));
  const mine = 'owner_id = ?1 AND trashed = 0';

  if (hold) {
    // Nothing to see until Admin opens it again.
  } else if (view === 'shared') {
    const at = folderHash === '0' ? null : await reach('folder', folderHash, { user });
    if (at && at.right !== 'owner' && at.right !== 'link') {
      permission = at.right;
      const up = [at.row, ...at.parents];
      const given = new Set((await all("SELECT item_hash FROM telebey_cloud_shares WHERE item_type = 'folder' AND lower(shared_with_email) = ?", [mailOf(user)])).map((r) => String(r.item_hash)));
      const top = up.reduce((last, r, i) => (given.has(String(r.hash)) ? i : last), 0);
      breadcrumbs = up.slice(0, top + 1).reverse().map((r) => ({ hash: String(r.hash), name: String(r.name) }));
      inside = { hash: folderHash, name: String(at.row.name), from: String(at.row.owner_email), permission };
      here = toFolder(at.row, permission);
      [folderRows, fileRows] = await Promise.all([
        folders(`${mine} AND parent_hash = ?2`, [at.ownerId, folderHash]),
        files(`${mine} AND folder_hash = ?2`, [at.ownerId, folderHash])
      ]);
    } else {
      folderHash = '0';
      const found = await sharedWith(user, q, kinds);
      return finish({ folders: found.folders, files: found.files, more: false });
    }
  } else if (view === 'trash') {
    [folderRows, fileRows] = await Promise.all([folders('owner_id = ?1 AND trashed = 1', [user.id]), files('owner_id = ?1 AND trashed = 1', [user.id])]);
  } else if (view === 'starred') {
    [folderRows, fileRows] = await Promise.all([
      folders(`${mine} AND starred = 1 AND hash NOT IN (SELECT hash FROM gone)`, [user.id]),
      files(`${mine} AND starred = 1 AND folder_hash NOT IN (SELECT hash FROM gone)`, [user.id])
    ]);
  } else if (view === 'photos') {
    fileRows = await files(`${mine} AND folder_hash NOT IN (SELECT hash FROM gone)`, [user.id], "COALESCE(NULLIF(taken_at, ''), created_at) DESC");
  } else if (view === 'mine') {
    [folderRows, fileRows] = await Promise.all([
      folders(`${mine} AND is_shared = 1 AND hash NOT IN (SELECT hash FROM gone)`, [user.id]),
      files(`${mine} AND is_shared = 1 AND folder_hash NOT IN (SELECT hash FROM gone)`, [user.id])
    ]);
  } else if (view === 'recent' || view === 'big') {
    fileRows = await files(`${mine} AND folder_hash NOT IN (SELECT hash FROM gone)`, [user.id], view === 'big' ? 'size_bytes DESC' : 'updated_at DESC', 60);
  } else if (q) {
    folderHash = '0';
    [folderRows, fileRows] = await Promise.all([
      folders(`${mine} AND hash NOT IN (SELECT hash FROM gone)`, [user.id]),
      files(`${mine} AND folder_hash NOT IN (SELECT hash FROM gone)`, [user.id])
    ]);
  } else {
    const known = new Map(tree.map((f) => [f.hash, f]));
    if (!known.has(folderHash)) folderHash = '0';
    for (let at = known.get(folderHash); at && breadcrumbs.length < 40; at = known.get(at.parentHash)) breadcrumbs.unshift({ hash: at.hash, name: at.name });
    [folderRows, fileRows] = await Promise.all([folders(`${mine} AND parent_hash = ?2`, [user.id, folderHash]), files(`${mine} AND folder_hash = ?2`, [user.id, folderHash])]);
    if (folderHash !== '0') {
      const [row] = await all('SELECT * FROM telebey_cloud_folders WHERE hash = ? AND owner_id = ?', [folderHash, user.id]);
      here = toFolder(row, 'owner', folderRows.length + fileRows.length);
      await addSharing(user.id, [{ type: 'folder', item: here, row }]);
    }
  }

  const more = fileRows.length > most;
  const list = { folders: folderRows.map((r) => toFolder(r, permission)), files: fileRows.slice(0, most).map((r) => toFile(r, permission)), more };
  if (permission === 'owner') {
    await addSharing(user.id, [
      ...list.folders.map((item, i) => ({ type: 'folder' as const, item, row: folderRows[i] })),
      ...list.files.map((item, i) => ({ type: 'file' as const, item, row: fileRows[i] }))
    ]);
  }
  return finish(list);

  async function finish(list: { folders: CloudFolder[]; files: CloudFile[]; more: boolean }) {
    await countItems(list.folders);
    return { view, folderHash, breadcrumbs, inside, here, ...list, pages, page, ...frame };
  }
}

async function sharedWith(user: CloudUser, q: string, kinds: string[] | null) {
  const mail = mailOf(user);
  const rows = mail ? await all('SELECT item_type, item_hash FROM telebey_cloud_shares WHERE lower(shared_with_email) = ? ORDER BY created_at DESC LIMIT 500', [mail]) : [];
  const found = (await Promise.all(rows.map((r) => reach(r.item_type === 'folder' ? 'folder' : 'file', String(r.item_hash), { user })))).filter(
    (at): at is Reach => !!at && at.right !== 'owner' && String(at.row.name).toLowerCase().includes(q.toLowerCase())
  );
  const right = (at: Reach) => (at.right === 'edit' ? 'edit' : 'view');
  return {
    folders: kinds ? [] : found.filter((at) => at.type === 'folder').map((at) => toFolder(at.row, right(at))),
    files: found.filter((at) => at.type === 'file' && (!kinds || kinds.includes(String(at.row.file_type)))).map((at) => toFile(at.row, right(at)))
  };
}

// ─── Doing things ───────────────────────────────────────────────────────────

const DEEPEST = 20;

export async function createCloudFolder(user: CloudUser, rawName: string, parentHash = '0'): Promise<CloudFolder> {
  const name = cleanName(rawName, '');
  if (!name) throw new Error('Give the folder a name.');
  const to = await mayPut(user, parentHash);
  if (to.depth >= DEEPEST) throw new Error('This folder is already very deep. Make the new one higher up.');
  if (tooManyBy(user.id, 'cloud folders', 200)) throw new Error(TOO_MANY);
  const at = now();
  const row = {
    id: randomUUID(), hash: makeHash(), parent_hash: to.folderHash, name: await freeName(to.ownerId, to.folderHash, name, 'folder'),
    owner_id: to.ownerId, owner_email: to.ownerEmail, owner_name: to.ownerName, created_at: at, updated_at: at
  };
  await run(
    `INSERT INTO telebey_cloud_folders (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`,
    Object.values(row)
  );
  await logCloudActivity(to.ownerId, user.displayName, 'folder.created', 'folder', row.hash, row.name);
  emitCloudEvent(to.ownerId, { type: 'folder.created', folderHash: to.folderHash, fileName: row.name, actor: user.displayName });
  return { ...toFolder(row as unknown as Row, to.ownerId === user.id ? 'owner' : 'edit'), ...(to.ownerId === user.id ? { shares: [], link: null } : {}) };
}

/** A whole file in one go. The page, the apps and the SDK send pieces instead, see cloudDropbox.ts. */
export async function uploadCloudFile(user: CloudUser, file: File, folderHash = '0', source: 'web' | 'sdk' = 'web'): Promise<CloudFile> {
  const to = await mayPut(user, folderHash);
  const saved = await saveWholeFile(file, { ...to, actorName: user.displayName, source });
  return to.ownerId === user.id ? saved.file : { ...saved.file, permission: 'edit', from: to.ownerEmail, shares: undefined, link: undefined };
}

async function removeFile(ownerId: string, row: Row): Promise<void> {
  const hash = String(row.hash);
  await deleteCloudObject(ownerId, String(row.storage_name));
  await cleanupFileVersions(ownerId, hash);
  await together(
    ["DELETE FROM telebey_cloud_shares WHERE item_type = 'file' AND item_hash = ?", [hash]],
    ["DELETE FROM telebey_cloud_share_rules WHERE item_type = 'file' AND item_hash = ?", [hash]],
    ['DELETE FROM telebey_cloud_comments WHERE file_hash = ?', [hash]],
    ['DELETE FROM telebey_cloud_files WHERE owner_id = ? AND hash = ?', [ownerId, hash]]
  );
}

async function foldersUnder(ownerId: string, hash: string): Promise<string[]> {
  return (await all(
    `WITH RECURSIVE down(hash) AS (
        SELECT hash FROM telebey_cloud_folders WHERE hash = ?2 AND owner_id = ?1
        UNION SELECT f.hash FROM telebey_cloud_folders f JOIN down ON f.parent_hash = down.hash WHERE f.owner_id = ?1
      ) SELECT hash FROM down`,
    [ownerId, hash]
  )).map((r) => String(r.hash));
}

async function removeFolder(ownerId: string, hash: string): Promise<void> {
  for (const h of await foldersUnder(ownerId, hash)) {
    for (const f of await all('SELECT hash, storage_name FROM telebey_cloud_files WHERE owner_id = ? AND folder_hash = ?', [ownerId, h])) await removeFile(ownerId, f);
    await together(
      ["DELETE FROM telebey_cloud_shares WHERE item_type = 'folder' AND item_hash = ?", [h]],
      ["DELETE FROM telebey_cloud_share_rules WHERE item_type = 'folder' AND item_hash = ?", [h]],
      ['DELETE FROM telebey_cloud_folders WHERE owner_id = ? AND hash = ?', [ownerId, h]]
    );
  }
}

/** Turns the link on. It is a new address each time, so an old one never works again. */
async function linkOn(type: ItemType, hash: string): Promise<string> {
  const token = makeHash(16);
  await together(
    [
      `INSERT INTO telebey_cloud_share_rules (item_type, item_hash, expires_at, max_downloads, token, used, updated_at) VALUES (?, ?, NULL, NULL, ?, 0, ?)
        ON CONFLICT(item_type, item_hash) DO UPDATE SET expires_at = NULL, max_downloads = NULL, token = excluded.token, used = 0, updated_at = excluded.updated_at`,
      [type, hash, token, now()]
    ],
    [`UPDATE ${TABLE[type]} SET public_enabled = 1, is_shared = 1, password_hash = '' WHERE hash = ?`, [hash]]
  );
  return token;
}

async function linkOff(type: ItemType, hash: string): Promise<void> {
  await together(
    ['DELETE FROM telebey_cloud_share_rules WHERE item_type = ? AND item_hash = ?', [type, hash]],
    [
      `UPDATE ${TABLE[type]} SET public_enabled = 0, password_hash = '', is_shared = EXISTS (SELECT 1 FROM telebey_cloud_shares WHERE item_type = ? AND item_hash = ?) WHERE hash = ?`,
      [type, hash, hash]
    ]
  );
}

const linkOf = async (type: ItemType, hash: string): Promise<CloudLink | null> => {
  const [rule] = await all("SELECT * FROM telebey_cloud_share_rules WHERE item_type = ? AND item_hash = ? AND token != ''", [type, hash]);
  const [item] = await all(`SELECT password_hash FROM ${TABLE[type]} WHERE hash = ? AND public_enabled = 1`, [hash]);
  return rule && item ? toLink(rule, item) : null;
};

async function sharedFlag(type: ItemType, hash: string): Promise<void> {
  await run(
    `UPDATE ${TABLE[type]} SET is_shared = (public_enabled = 1 OR EXISTS (SELECT 1 FROM telebey_cloud_shares WHERE item_type = ? AND item_hash = ?)) WHERE hash = ?`,
    [type, hash, hash]
  );
}

const isEmail = (text: string) => text.length <= 200 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(text);

export interface CloudAction {
  action: string;
  itemType?: ItemType;
  hash?: string;
  name?: string;
  targetFolderHash?: string;
  enabled?: boolean;
  password?: string;
  email?: string;
  emails?: string;
  message?: string;
  permission?: SharePermission;
  expiresAt?: string | null;
  maxDownloads?: number | null;
  /** The link somebody came with, to save a file from it. */
  link?: string;
  unlock?: string;
}

export async function performCloudAction(user: CloudUser, p: CloudAction): Promise<{ ok: true; message: string; hash?: string; emailed?: number; link?: CloudLink | null }> {
  if (await onHold(user.id)) throw new Error(ON_HOLD);

  if (p.action === 'empty-trash') {
    for (const f of await all('SELECT hash FROM telebey_cloud_folders WHERE owner_id = ? AND trashed = 1', [user.id])) await removeFolder(user.id, String(f.hash));
    for (const f of await all('SELECT hash, storage_name FROM telebey_cloud_files WHERE owner_id = ? AND trashed = 1', [user.id])) await removeFile(user.id, f);
    return done(user.id, 'The trash is empty.');
  }

  const type = p.itemType;
  if (type !== 'file' && type !== 'folder') throw new Error(GONE);
  const at = await reach(type, p.hash ?? '', { user, link: p.link, unlock: p.unlock });
  if (!at) throw new Error(GONE);
  const { row, ownerId, right } = at;
  const hash = String(row.hash);
  const name = String(row.name);
  const table = TABLE[type];

  if (p.action === 'save-to-drive' && type === 'file') {
    if (at.right === 'owner' && flag(row.trashed)) throw new Error(GONE);
    const to = await mayPut(user, p.targetFolderHash ?? '0');
    if (at.link && !(await takeOne(at.link))) throw new Error(GONE);
    const copy = await copyFile(row, to, user);
    return { ...(await done(to.ownerId, 'Saved to your Cloud.')), hash: copy.hash };
  }

  if (p.action === 'rename' && (right === 'owner' || right === 'edit')) {
    const next = await newName(type, row, p.name ?? '');
    await run(`UPDATE ${table} SET name = ?, updated_at = ? WHERE hash = ?`, [next, now(), hash]);
    return done(ownerId, 'Renamed.');
  }

  if (right !== 'owner') {
    if (p.action === 'unshare-self' || p.action === 'trash') {
      const res = await run('DELETE FROM telebey_cloud_shares WHERE item_type = ? AND item_hash = ? AND lower(shared_with_email) = ?', [type, hash, mailOf(user)]);
      if (!res.rowsAffected) throw new Error('This is inside a folder that is shared with you. Remove that folder instead.');
      await sharedFlag(type, hash);
      return done(ownerId, 'Taken off your list.');
    }
    throw new Error('Only the owner can do that.');
  }

  switch (p.action) {
    case 'star':
    case 'unstar':
      await run(`UPDATE ${table} SET starred = ? WHERE hash = ?`, [p.action === 'star' ? 1 : 0, hash]);
      return done(ownerId, p.action === 'star' ? 'Added to your favourites.' : 'Taken out of your favourites.');

    case 'move': {
      const target = p.targetFolderHash && p.targetFolderHash !== '0' ? p.targetFolderHash : '0';
      const to = await mayPut(user, target);
      if (to.ownerId !== user.id) throw new Error('You can only move things within your own Cloud. Make a copy instead.');
      if (type === 'folder') {
        const under = await foldersUnder(ownerId, hash);
        if (under.includes(target)) throw new Error('A folder can’t go inside itself.');
        if (to.depth + (await depthOf(ownerId, hash)) > DEEPEST) throw new Error('This folder is already very deep. Make the new one higher up.');
      }
      const col = type === 'folder' ? 'parent_hash' : 'folder_hash';
      if (String(row[col]) !== target) {
        await run(`UPDATE ${table} SET ${col} = ?, name = ?, updated_at = ? WHERE hash = ?`, [target, await freeName(ownerId, target, name, type), now(), hash]);
      }
      return done(ownerId, 'Moved.');
    }

    case 'copy': {
      if (type !== 'file') throw new Error('Only files can be copied.');
      const to = await mayPut(user, String(row.folder_hash));
      return { ...(await done(ownerId, 'Copied.')), hash: (await copyFile(row, to, user)).hash };
    }

    case 'trash':
      await run(`UPDATE ${table} SET trashed = 1, updated_at = ? WHERE hash = ?`, [now(), hash]);
      return done(ownerId, 'Moved to the trash.');

    case 'restore': {
      // The folder it came from can be gone by now. Then it comes back at the top.
      const col = type === 'folder' ? 'parent_hash' : 'folder_hash';
      const home = String(row[col]);
      const alive = home === '0' || (at.parents.length > 0 && !at.parents.some((r) => flag(r.trashed)));
      const to = alive ? home : '0';
      await run(`UPDATE ${table} SET trashed = 0, ${col} = ?, name = ?, updated_at = ? WHERE hash = ?`, [to, await freeName(ownerId, to, name, type), now(), hash]);
      return done(ownerId, 'It’s back.');
    }

    case 'delete':
      if (type === 'folder') await removeFolder(ownerId, hash);
      else await removeFile(ownerId, row);
      await logCloudActivity(ownerId, user.displayName, 'item.deleted', type, hash, name);
      return done(ownerId, 'Deleted for good.');

    case 'share-link': {
      if (!p.enabled) {
        await linkOff(type, hash);
        return { ...(await done(ownerId, 'The link is off.')), link: null };
      }
      if (!(await cloudDoors()).links) throw new Error('Links are turned off right now.');
      if (!(await linkOf(type, hash))) await linkOn(type, hash);
      await logCloudActivity(ownerId, user.displayName, 'share.link', type, hash, name);
      return { ...(await done(ownerId, 'The link is on.')), link: await linkOf(type, hash) };
    }

    case 'share-rules': {
      if (!(await linkOf(type, hash))) throw new Error('Turn the link on first.');
      const set = (what: string, args: InValue[]) => run(`UPDATE telebey_cloud_share_rules SET ${what}, updated_at = ? WHERE item_type = ? AND item_hash = ?`, [...args, now(), type, hash]);
      const until = p.expiresAt ? Date.parse(p.expiresAt) : null;
      if (until !== null && !(until > Date.now() && until < Date.now() + 5 * 366 * 864e5)) throw new Error('Pick a day in the future.');
      const max = p.maxDownloads ? Math.floor(p.maxDownloads) : null;
      if (max !== null && !(max >= 1 && max <= 100_000)) throw new Error('Type a number of downloads, 1 or more.');
      if (p.expiresAt !== undefined) await set('expires_at = ?', [until === null ? null : new Date(until).toISOString()]);
      // The count starts now. Otherwise a limit on a link that people already used would end it right away.
      if (p.maxDownloads !== undefined) await set('max_downloads = ?, used = 0', [max]);
      return { ...(await done(ownerId, 'Saved.')), link: await linkOf(type, hash) };
    }

    case 'share-password': {
      const password = (p.password ?? '').trim();
      if (password && password.length < 6) throw new Error('Use at least 6 characters for the password.');
      if (!(await linkOf(type, hash))) {
        if (!password) throw new Error('Turn the link on first.');
        if (!(await cloudDoors()).links) throw new Error('Links are turned off right now.');
        await linkOn(type, hash);
      }
      await run(`UPDATE ${table} SET password_hash = ? WHERE hash = ?`, [password ? await hashPassword(password) : '', hash]);
      return { ...(await done(ownerId, password ? 'The link has a password now.' : 'The password is off.')), link: await linkOf(type, hash) };
    }

    case 'share-user':
    case 'change-permission': {
      const mail = (p.email ?? '').trim().toLowerCase();
      if (!isEmail(mail)) throw new Error('Enter a full email address.');
      // They see who it comes from, so that has to be true.
      if (!user.sure) throw new Error(CONFIRM_FIRST);
      if (mail === user.email.trim().toLowerCase()) throw new Error('That’s you. It’s already yours.');
      const permission = p.permission === 'edit' ? 'edit' : 'view';
      const people = await all('SELECT shared_with_email, permission FROM telebey_cloud_shares WHERE item_type = ? AND item_hash = ?', [type, hash]);
      const before = people.find((r) => String(r.shared_with_email).toLowerCase() === mail);
      if (!before && p.action === 'change-permission') throw new Error(GONE);
      if (!before && people.length >= 50) throw new Error('You can share this with 50 people at most.');
      if (!before && tooManyBy(user.id, 'cloud people', 40, 24)) throw new Error('That’s a lot of people in one day. Try again tomorrow.');
      await run(
        `INSERT INTO telebey_cloud_shares (id, item_type, item_hash, owner_id, shared_with_email, permission, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(item_type, item_hash, shared_with_email) DO UPDATE SET permission = excluded.permission`,
        [randomUUID(), type, hash, user.id, mail, permission, now()]
      );
      await sharedFlag(type, hash);
      if (!before) {
        await tell({ email: mail }, user.displayName, type, hash, `${user.displayName} shared “${name}” with you.`);
        void mailShare(user, mail, { name, url: `${siteUrl()}/cloud?view=shared` });
        await logCloudActivity(ownerId, user.displayName, 'share.person', type, hash, name, mail);
      } else if (before.permission !== permission) {
        await tell({ email: mail }, user.displayName, type, hash, permission === 'edit' ? `You can now change “${name}”.` : `You can now only look at “${name}”.`);
      }
      return done(ownerId, before ? 'Changed.' : 'Shared.');
    }

    case 'unshare-user':
      await run('DELETE FROM telebey_cloud_shares WHERE item_type = ? AND item_hash = ? AND lower(shared_with_email) = ?', [type, hash, (p.email ?? '').trim().toLowerCase()]);
      await sharedFlag(type, hash);
      return done(ownerId, 'They can’t open it any more.');

    case 'email-share': {
      const doors = await cloudDoors();
      if (!doors.links || !doors.mail) throw new Error('Emailing links is turned off right now.');
      if (!user.sure) throw new Error(CONFIRM_FIRST);
      const to = [...new Set((p.emails ?? p.email ?? '').split(/[,\s;]+/).map((s) => s.trim().toLowerCase()).filter(isEmail))].slice(0, 5);
      if (!to.length) throw new Error('Enter a full email address.');
      if (!(await linkOf(type, hash))) await linkOn(type, hash);
      const link = (await linkOf(type, hash))!;
      let emailed = 0;
      for (const mail of to) {
        // The address in the mail is ours. What the browser sends along for it is never used.
        if (await mailShare(user, mail, { name, url: link.url, note: p.message, hasPassword: link.hasPassword })) emailed++;
      }
      if (!emailed) throw new Error('We couldn’t send that email. Copy the link and send it yourself.');
      await logCloudActivity(ownerId, user.displayName, 'share.mailed', type, hash, name);
      return { ...(await done(ownerId, 'Sent.')), emailed, link };
    }

    default:
      throw new Error('We don’t know that button. Reload the page.');
  }
}

async function done(ownerId: string, message: string): Promise<{ ok: true; message: string }> {
  emitCloudEvent(ownerId, { type: 'workspace.changed' });
  return { ok: true, message };
}

/** How many folders are stacked inside this one, itself included. */
async function depthOf(ownerId: string, hash: string): Promise<number> {
  const [r] = await all(
    `WITH RECURSIVE down(hash, depth) AS (
        SELECT hash, 1 FROM telebey_cloud_folders WHERE hash = ?2 AND owner_id = ?1
        UNION SELECT f.hash, down.depth + 1 FROM telebey_cloud_folders f JOIN down ON f.parent_hash = down.hash WHERE f.owner_id = ?1 AND down.depth < 60
      ) SELECT MAX(depth) AS n FROM down`,
    [ownerId, hash]
  );
  return Number(r?.n ?? 1);
}

/** A file keeps its kind when it is renamed, so nobody can turn one into something we don't take. */
async function newName(type: ItemType, row: Row, raw: string): Promise<string> {
  let next = cleanName(raw, '');
  if (!next) throw new Error('Type a name.');
  const ext = type === 'file' ? String(row.ext) : '';
  if (ext && extOf(next) !== ext) next = cleanName(`${next}.${ext}`);
  const col = type === 'file' ? 'folder_hash' : 'parent_hash';
  const [taken] = await all(`SELECT 1 FROM ${TABLE[type]} WHERE owner_id = ? AND ${col} = ? AND lower(name) = lower(?) AND hash != ? AND trashed = 0 LIMIT 1`, [
    String(row.owner_id), String(row[col]), next, String(row.hash)
  ]);
  if (taken) throw new Error('Something here already has that name.');
  return next;
}

function copyFile(row: Row, to: { folderHash: string; ownerId: string; ownerEmail: string; ownerName: string }, user: CloudUser): Promise<CloudFile> {
  return inLine(to.ownerId, async () => {
    const sizeBytes = Number(row.size_bytes);
    await needSpace(to.ownerId, sizeBytes);
    const ext = extOf(String(row.name));
    const storageName = objectName(ext);
    await copyCloudObject(String(row.owner_id), String(row.storage_name), to.ownerId, storageName);
    const { file } = await saveCloudFile({
      ...to, actorName: user.displayName, name: String(row.name), storageName, mime: String(row.mime), type: String(row.file_type) as CloudFileType, sizeBytes, source: 'copy',
      takenAt: String(row.taken_at)
    });
    if (!Number(row.thumb_bytes)) return file;
    await copyCloudObject(String(row.owner_id), thumbName(String(row.storage_name)), to.ownerId, thumbName(storageName));
    await run('UPDATE telebey_cloud_files SET thumb_bytes = ? WHERE hash = ?', [Number(row.thumb_bytes), file.hash]);
    return { ...file, thumb: true };
  });
}

// ─── Links ──────────────────────────────────────────────────────────────────

export type PublicFile = Pick<CloudFile, 'hash' | 'name' | 'ext' | 'fileType' | 'preview' | 'thumb' | 'sizeBytes' | 'updatedAt'>;
export type PublicShare =
  | { state: 'locked' }
  | { state: 'ended'; reason: string }
  | {
      state: 'open';
      type: ItemType;
      name: string;
      /** Downloads are counted, so there is nothing to look at before you save it. */
      counted: boolean;
      left: number | null;
      expiresAt: string | null;
      file: PublicFile | null;
      folderHash: string;
      breadcrumbs: CloudBreadcrumb[];
      folders: { hash: string; name: string; itemCount: number }[];
      files: PublicFile[];
      sizeBytes: number;
    };

/** What a visitor with a link gets to know. Before the password that is only that there is one. Whose it is stays private. */
export async function getPublicShare(token: string, unlock?: string, folderHash?: string | null): Promise<PublicShare | null> {
  const link = await findLink(token, unlock);
  if (!link) return null;
  if (link.state === 'locked') return { state: 'locked' };
  if (link.state === 'ended') return { state: 'ended', reason: link.reason };

  const visitor: Visitor = { user: null, link: token, unlock };
  const at = await reach(link.type, link.hash, visitor);
  if (!at) return null;
  const counted = link.maxDownloads !== null;
  const open = (r: Row): PublicFile => {
    const f = toFile(r, 'view');
    return { hash: f.hash, name: f.name, ext: f.ext, fileType: f.fileType, preview: counted ? null : f.preview, thumb: !counted && f.thumb, sizeBytes: f.sizeBytes, updatedAt: f.updatedAt };
  };
  const shared = {
    state: 'open' as const, type: link.type, name: String(at.row.name), counted, left: counted ? link.maxDownloads! - link.used : null, expiresAt: link.expiresAt
  };
  if (link.type === 'file') {
    const file = open(at.row);
    return { ...shared, file, folderHash: '0', breadcrumbs: [], folders: [], files: [], sizeBytes: file.sizeBytes };
  }

  const inner = folderHash && folderHash !== link.hash ? await reach('folder', folderHash, visitor) : at;
  if (!inner) return null;
  const up = [inner.row, ...inner.parents];
  const crumbs = up.slice(0, up.findIndex((r) => String(r.hash) === link.hash) + 1).reverse().map((r) => ({ hash: String(r.hash), name: String(r.name) }));
  const here = String(inner.row.hash);
  const [folders, files] = await Promise.all([
    all('SELECT * FROM telebey_cloud_folders WHERE owner_id = ? AND parent_hash = ? AND trashed = 0 ORDER BY name COLLATE NOCASE LIMIT 1000', [at.ownerId, here]),
    all('SELECT * FROM telebey_cloud_files WHERE owner_id = ? AND folder_hash = ? AND trashed = 0 ORDER BY name COLLATE NOCASE LIMIT 1000', [at.ownerId, here])
  ]);
  const shown = folders.map((r) => toFolder(r, 'view'));
  await countItems(shown);
  const list = files.map(open);
  return {
    ...shared, file: null, folderHash: here, breadcrumbs: crumbs, folders: shown.map((f) => ({ hash: f.hash, name: f.name, itemCount: f.itemCount })), files: list,
    sizeBytes: list.reduce((sum, f) => sum + f.sizeBytes, 0)
  };
}

export const unlockPublicShare = unlockLink;

/** Hands out a file, or null when this visitor can't have it. */
export async function streamCloudFile(
  hash: string,
  options: Visitor & { download: boolean; method: string; range: string | null; have?: string | null }
): Promise<Response | null> {
  const at = await reach('file', hash, options);
  if (!at) return null;
  const { row, ownerId, link } = at;
  const counted = link !== null && link.maxDownloads !== null;
  // Looking is also getting, so a link with a number on it only gives whole downloads, one count each.
  if (counted && !options.download) return null;

  const etag = counted ? '' : `"${createHash('sha256').update(String(row.storage_name)).digest('base64url').slice(0, 22)}"`;
  const headers = fileHeaders(String(row.name), String(row.mime), options.download, etag);
  if (options.method === 'HEAD') return new Response(null, { headers: { ...headers, 'content-length': String(row.size_bytes) } });
  if (etag && options.have?.split(',').some((x) => x.trim().replace(/^W\//, '') === etag)) return new Response(null, { status: 304, headers });

  const range = counted ? null : options.range;
  const whole = !range || /^bytes=0-/.test(range);
  if (link && options.download && whole && !(await takeOne(link))) return null;
  const response = await openCloudObjectResponse(ownerId, String(row.storage_name), headers, range);
  if (response && options.download && whole && at.right !== 'owner') await run('UPDATE telebey_cloud_files SET downloads = downloads + 1 WHERE hash = ?', [hash]);
  return response;
}

// ─── Small pictures ─────────────────────────────────────────────────────────

/** For a file that came without one, such as after putting an older version back. From somebody who may change the file. */
export async function saveCloudThumb(user: CloudUser, hash: string, bytes: Buffer, of: string): Promise<boolean> {
  const at = await reach('file', hash, { user });
  // Not for a file that was replaced while the picture was being made.
  if (!at || (at.right !== 'owner' && at.right !== 'edit') || String(at.row.updated_at) !== of) return false;
  return keepThumb(at.ownerId, hash, String(at.row.storage_name), String(at.row.file_type), bytes);
}

export async function streamCloudThumb(hash: string, visitor: Visitor): Promise<Response | null> {
  const at = await reach('file', hash, visitor);
  // A link that counts downloads shows nothing beforehand.
  if (!at || !Number(at.row.thumb_bytes) || at.link?.maxDownloads != null) return null;
  // The page asks with the time of the last change in the address, so a new picture has a new address.
  const headers = { ...fileHeaders('small.jpg', 'image/jpeg', false), 'cache-control': 'private, max-age=86400' };
  return openCloudObjectResponse(at.ownerId, thumbName(String(at.row.storage_name)), headers, null);
}

// ─── Messages in Cloud ──────────────────────────────────────────────────────

export interface CloudNotification { id: string; fromName: string; itemType: string; itemHash: string; body: string; isRead: boolean; createdAt: string }

/** To somebody we know, or to whoever has that email address. The texts are fixed sentences, so the page can translate them. */
export async function tell(to: { id: string } | { email: string }, fromName: string, itemType: string, itemHash: string, body: string): Promise<void> {
  const [id, email] = 'id' in to ? [to.id, ''] : [null, to.email.trim().toLowerCase()];
  if (!id && !email) return;
  await run('INSERT INTO telebey_cloud_notifications (id, user_id, user_email, from_name, item_type, item_hash, body, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)', [
    randomUUID(), id, email, fromName, itemType, itemHash, body, now()
  ]);
}
const FOR_ME = "(user_id = ? OR (user_id IS NULL AND user_email = ? AND user_email != ''))";

export async function listCloudNotifications(user: CloudUser): Promise<{ notifications: CloudNotification[]; unreadCount: number }> {
  const rows = await all(`SELECT * FROM telebey_cloud_notifications WHERE ${FOR_ME} ORDER BY created_at DESC LIMIT 40`, [user.id, mailOf(user)]);
  const notifications = rows.map((r) => ({
    id: String(r.id), fromName: String(r.from_name), itemType: String(r.item_type), itemHash: String(r.item_hash), body: String(r.body), isRead: flag(r.is_read), createdAt: String(r.created_at)
  }));
  return { notifications, unreadCount: notifications.filter((n) => !n.isRead).length };
}

export async function markNotificationsRead(user: CloudUser): Promise<void> {
  await run(`UPDATE telebey_cloud_notifications SET is_read = 1 WHERE is_read = 0 AND ${FOR_ME}`, [user.id, mailOf(user)]);
}

export async function deleteCloudNotification(user: CloudUser, id: string): Promise<void> {
  await run(`DELETE FROM telebey_cloud_notifications WHERE id = ? AND ${FOR_ME}`, [id, user.id, mailOf(user)]);
}

// ─── Keys for programs ──────────────────────────────────────────────────────

export interface CloudApiKeyInfo { id: string; keyPrefix: string; blocked: boolean; requests: number; lastUsedAt: string | null; createdAt: string }

const keyHash = (key: string) => createHash('sha256').update(key).digest('hex');
const keyInfo = (r: Row): CloudApiKeyInfo => ({
  id: String(r.id), keyPrefix: String(r.key_prefix), blocked: flag(r.blocked), requests: Number(r.requests ?? 0), lastUsedAt: r.last_used_at ? String(r.last_used_at) : null, createdAt: String(r.created_at)
});

export async function getUserApiKey(userId: string): Promise<CloudApiKeyInfo | null> {
  const [r] = await all('SELECT * FROM telebey_cloud_api_keys WHERE user_id = ? ORDER BY created_at DESC LIMIT 1', [userId]);
  return r ? keyInfo(r) : null;
}

export async function generateUserApiKey(user: CloudUser): Promise<{ apiKey: string; info: CloudApiKeyInfo }> {
  if (await onHold(user.id)) throw new Error(ON_HOLD);
  if (!(await cloudDoors()).api) throw new Error('Keys for programs are turned off.');
  if (tooManyBy(user.id, 'cloud key', 5)) throw new Error(TOO_MANY);
  const apiKey = `tbc_${randomBytes(24).toString('base64url')}`;
  await together(
    ['DELETE FROM telebey_cloud_api_keys WHERE user_id = ?', [user.id]],
    [
      'INSERT INTO telebey_cloud_api_keys (id, user_id, user_email, user_name, key_prefix, key_hash, blocked, requests, last_used_at, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, NULL, ?)',
      [randomUUID(), user.id, user.email, user.displayName, `${apiKey.slice(0, 8)}…${apiKey.slice(-4)}`, keyHash(apiKey), now()]
    ]
  );
  await tell({ id: user.id }, '', '', '', 'A key for programs was made for your Cloud. Wasn’t that you? Then remove it.');
  await logCloudActivity(user.id, user.displayName, 'key.created', 'key', '', '');
  return { apiKey, info: (await getUserApiKey(user.id))! };
}

export async function revokeUserApiKey(userId: string): Promise<void> {
  await run('DELETE FROM telebey_cloud_api_keys WHERE user_id = ?', [userId]);
}

export async function authenticateCloudApiKey(given: string | null, endpoint: string, ip: string): Promise<CloudUser | null> {
  const key = (given ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!/^tbc_[\w-]{32}$/.test(key) || !(await cloudDoors()).api) return null;
  const [r] = await all('SELECT * FROM telebey_cloud_api_keys WHERE key_hash = ? LIMIT 1', [keyHash(key)]);
  if (!r || flag(r.blocked) || (await onHold(String(r.user_id)))) return null;
  await together(
    ['UPDATE telebey_cloud_api_keys SET requests = requests + 1, last_used_at = ? WHERE id = ?', [now(), String(r.id)]],
    ['INSERT INTO telebey_cloud_api_logs (id, key_id, endpoint, ip_address, created_at) VALUES (?, ?, ?, ?, ?)', [randomUUID(), String(r.id), endpoint, ip.slice(0, 64), now()]]
  );
  const [id, email] = [String(r.user_id), String(r.user_email)];
  return { id, email, displayName: String(r.user_name), username: email, sure: await isSure(id, email) };
}

// ─── Admin ──────────────────────────────────────────────────────────────────

const forAdmin = <T extends CloudItem>(item: T, r: Row) => ({
  ...item, ownerId: String(r.owner_id), ownerEmail: String(r.owner_email ?? ''), ownerName: String(r.owner_name ?? ''), publicEnabled: flag(r.public_enabled), hasPassword: !!String(r.password_hash ?? '')
});

export async function getCloudAdminOverview() {
  const [settings, [s], kinds] = await Promise.all([
    getCloudSettings(),
    all(`SELECT
      (SELECT COUNT(*) FROM telebey_cloud_files) AS files,
      (SELECT COALESCE(SUM(size_bytes), 0) FROM telebey_cloud_files) + (SELECT COALESCE(SUM(size_bytes), 0) FROM telebey_cloud_file_versions) AS bytes,
      (SELECT COALESCE(SUM(downloads), 0) FROM telebey_cloud_files) AS downloads,
      (SELECT COUNT(*) FROM telebey_cloud_folders) AS folders,
      (SELECT COUNT(DISTINCT owner_id) FROM telebey_cloud_files) AS users,
      (SELECT COUNT(*) FROM telebey_cloud_shares) AS shares,
      (SELECT COUNT(*) FROM telebey_cloud_share_rules WHERE token != '') AS links,
      (SELECT COUNT(*) FROM telebey_cloud_api_keys) AS keys`),
    all('SELECT file_type, COUNT(*) AS n, COALESCE(SUM(size_bytes), 0) AS bytes FROM telebey_cloud_files GROUP BY file_type')
  ]);
  return {
    settings,
    disk: diskSpace(),
    stats: {
      totalFiles: Number(s.files), totalBytes: Number(s.bytes), totalDownloads: Number(s.downloads), totalFolders: Number(s.folders), activeUsers: Number(s.users),
      totalShares: Number(s.shares), totalLinks: Number(s.links), totalApiKeys: Number(s.keys),
      breakdown: Object.fromEntries(kinds.map((r) => [String(r.file_type || 'other'), { count: Number(r.n), bytes: Number(r.bytes) }]))
    }
  };
}

export async function getCloudAdminFull(q = '') {
  const like = `%${q.trim().toLowerCase().replace(/[\\%_]/g, '\\$&')}%`;
  const where = "WHERE lower(name || ' ' || owner_email || ' ' || owner_name) LIKE ? ESCAPE '\\'";
  const [overview, files, folders, owners, held, keys] = await Promise.all([
    getCloudAdminOverview(),
    all(`SELECT * FROM telebey_cloud_files ${where} ORDER BY updated_at DESC LIMIT 200`, [like]),
    all(`SELECT * FROM telebey_cloud_folders ${where} ORDER BY updated_at DESC LIMIT 200`, [like]),
    all(`SELECT owner_id, MAX(owner_email) AS email, MAX(owner_name) AS name, SUM(n) AS files, SUM(bytes) AS bytes, MAX(at) AS at FROM (
        SELECT owner_id, owner_email, owner_name, 1 AS n, size_bytes AS bytes, updated_at AS at FROM telebey_cloud_files
        UNION ALL SELECT owner_id, owner_email, owner_name, 0, 0, updated_at FROM telebey_cloud_folders
        UNION ALL SELECT owner_id, NULL, NULL, 0, size_bytes, created_at FROM telebey_cloud_file_versions
      ) GROUP BY owner_id ORDER BY bytes DESC LIMIT 500`),
    all('SELECT * FROM telebey_cloud_banned_users'),
    all('SELECT * FROM telebey_cloud_api_keys ORDER BY created_at DESC LIMIT 100')
  ]);
  const holds = new Map(held.map((r) => [String(r.user_id), r]));
  const users = owners.map((r) => ({
    userId: String(r.owner_id), email: String(r.email ?? ''), name: String(r.name ?? ''), fileCount: Number(r.files), usedBytes: Number(r.bytes),
    percent: Math.min(100, Math.round((Number(r.bytes) / overview.settings.quotaBytes) * 1000) / 10), lastActive: String(r.at ?? ''),
    banned: holds.has(String(r.owner_id)), banReason: String(holds.get(String(r.owner_id))?.reason ?? '')
  }));
  for (const [userId, r] of holds) {
    if (!users.some((u) => u.userId === userId)) {
      users.push({ userId, email: String(r.user_email), name: String(r.user_email), fileCount: 0, usedBytes: 0, percent: 0, lastActive: String(r.created_at), banned: true, banReason: String(r.reason) });
    }
  }
  const term = q.trim().toLowerCase();
  return {
    ...overview,
    files: files.map((r) => forAdmin(toFile(r), r)),
    folders: folders.map((r) => forAdmin(toFolder(r), r)),
    users: users.filter((u) => `${u.email} ${u.name} ${u.userId}`.toLowerCase().includes(term)),
    apiKeys: keys.map((r) => ({ ...keyInfo(r), userId: String(r.user_id), userEmail: String(r.user_email), userName: String(r.user_name) }))
  };
}

export async function adminPerformCloudAction(p: {
  action: string; itemType?: ItemType; hash?: string; userId?: string; userEmail?: string; reason?: string; keyId?: string; blocked?: boolean;
}): Promise<{ ok: true; message: string }> {
  const needed = (value: string | undefined) => {
    if (!value?.trim()) throw new Error(GONE);
    return value.trim();
  };
  switch (p.action) {
    case 'delete-item': {
      const type = p.itemType ?? 'file';
      const [row] = await all(`SELECT * FROM ${TABLE[type]} WHERE hash = ? LIMIT 1`, [needed(p.hash)]);
      if (!row) throw new Error(GONE);
      if (type === 'folder') await removeFolder(String(row.owner_id), String(row.hash));
      else await removeFile(String(row.owner_id), row);
      emitCloudEvent(String(row.owner_id), { type: 'workspace.changed' });
      await logAudit('admin', 'cloud.item.delete', String(row.hash), `Deleted a ${type} from Telebey Cloud`);
      return { ok: true, message: 'Deleted for good.' };
    }
    case 'ban-user': {
      const userId = needed(p.userId);
      const reason = p.reason?.trim() || 'Put on hold in Admin';
      await run('INSERT INTO telebey_cloud_banned_users (user_id, user_email, reason, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET reason = excluded.reason', [
        userId, p.userEmail?.trim() ?? '', reason, now()
      ]);
      await logAudit('admin', 'cloud.user.ban', userId, reason);
      return { ok: true, message: 'Their Cloud is on hold. Links, uploads and keys stopped too.' };
    }
    case 'unban-user': {
      const userId = needed(p.userId);
      await run('DELETE FROM telebey_cloud_banned_users WHERE user_id = ?', [userId]);
      await logAudit('admin', 'cloud.user.unban', userId, 'Cloud works again');
      return { ok: true, message: 'Their Cloud works again.' };
    }
    case 'toggle-key':
      await run('UPDATE telebey_cloud_api_keys SET blocked = ? WHERE id = ?', [p.blocked ? 1 : 0, needed(p.keyId)]);
      await logAudit('admin', 'cloud.apikey.toggle', p.keyId!, p.blocked ? 'Blocked key' : 'Unblocked key');
      return { ok: true, message: p.blocked ? 'The key is blocked.' : 'The key works again.' };
    case 'delete-key':
      await run('DELETE FROM telebey_cloud_api_keys WHERE id = ?', [needed(p.keyId)]);
      await logAudit('admin', 'cloud.apikey.delete', p.keyId!, 'Removed key');
      return { ok: true, message: 'The key is gone.' };
    default:
      throw new Error('We don’t know that button. Reload the page.');
  }
}

