import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { InValue, Row } from '@libsql/client';
import { sessionSecret } from './authenticSession';
import { cloudDoors } from './cloudSettings';
import { cloudDb } from './cloudTables';
import { hashPassword, isOldHash, isPassword } from './passwords';

/**
 * The lock on Telebey Cloud. Every door asks `reach` whether this visitor may touch this file or folder, and gets nothing
 * unless one of these holds: it is theirs, somebody shared it with their confirmed email address, or they came with a link that is on,
 * not over, not used up and unlocked. Nothing in the trash and nothing of a suspended person leaves the building.
 */

export type ItemType = 'file' | 'folder';
export type Right = 'owner' | 'edit' | 'view' | 'link';
export interface Person { id: string; email: string; displayName: string; username: string; /** The address is theirs for sure, see ownEmail.ts. */ sure: boolean }
/** What others gave to an address is only for who really has it. */
export const mailOf = (user: Person): string => (user.sure ? user.email.trim().toLowerCase() : '');
export interface Visitor { user: Person | null; link?: string | null; unlock?: string }

export interface Link {
  token: string;
  type: ItemType;
  hash: string;
  ownerId: string;
  state: 'open' | 'locked' | 'ended';
  /** Why it ended. */
  reason: string;
  expiresAt: string | null;
  maxDownloads: number | null;
  used: number;
}

export interface Reach {
  type: ItemType;
  row: Row;
  ownerId: string;
  right: Right;
  /** The folders it is in, the nearest first. */
  parents: Row[];
  link: Link | null;
}

export const TABLE: Record<ItemType, string> = { file: 'telebey_cloud_files', folder: 'telebey_cloud_folders' };
export const makeHash = (bytes = 9): string => randomBytes(bytes).toString('base64url');
export const isHash = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{6,64}$/.test(value);

const one = async (sql: string, args: InValue[]) => (await (await cloudDb()).execute({ sql, args })).rows[0] as Row | undefined;

/** Suspended in Admin. */
export async function onHold(userId: string): Promise<boolean> {
  return !!(await one('SELECT 1 FROM telebey_cloud_banned_users WHERE user_id = ? LIMIT 1', [userId]));
}

export const ON_HOLD = 'Your Telebey Cloud is on hold. Message support for help.';

/** The folder and the ones around it, the nearest first. */
export async function foldersUp(ownerId: string, folderHash: string): Promise<Row[]> {
  if (!folderHash || folderHash === '0') return [];
  return (await (await cloudDb()).execute({
    sql: `WITH RECURSIVE up(hash, parent_hash, name, trashed, depth) AS (
        SELECT hash, parent_hash, name, trashed, 0 FROM telebey_cloud_folders WHERE hash = ?1 AND owner_id = ?2
        UNION ALL
        SELECT f.hash, f.parent_hash, f.name, f.trashed, up.depth + 1 FROM telebey_cloud_folders f JOIN up ON f.hash = up.parent_hash
        WHERE f.owner_id = ?2 AND up.depth < 40
      ) SELECT * FROM up ORDER BY depth`,
    args: [folderHash, ownerId]
  })).rows;
}

/** The best right that somebody's email address has on one of these: the item itself or a folder around it. */
async function personRight(chain: [ItemType, string][], who: string): Promise<'edit' | 'view' | null> {
  if (!who) return null;
  const rows = (await (await cloudDb()).execute({
    sql: `SELECT permission FROM telebey_cloud_shares WHERE lower(shared_with_email) = ? AND (${chain.map(() => '(item_type = ? AND item_hash = ?)').join(' OR ')})`,
    args: [who, ...chain.flat()]
  })).rows;
  return rows.some((r) => r.permission === 'edit') ? 'edit' : rows.length ? 'view' : null;
}

export async function reach(type: ItemType, hash: string, { user, link, unlock }: Visitor): Promise<Reach | null> {
  if (!isHash(hash)) return null;
  const row = await one(`SELECT * FROM ${TABLE[type]} WHERE hash = ? LIMIT 1`, [hash]);
  if (!row) return null;
  const ownerId = String(row.owner_id);
  if (await onHold(ownerId)) return null;
  const parents = await foldersUp(ownerId, String(type === 'file' ? row.folder_hash : row.parent_hash));
  const found = { type, row, ownerId, parents, link: null };
  if (user?.id === ownerId) return { ...found, right: 'owner' };

  if ([row, ...parents].some((r) => Number(r.trashed))) return null;
  const chain: [ItemType, string][] = [[type, hash], ...parents.map((p): [ItemType, string] => ['folder', String(p.hash)])];
  if (user && !(await onHold(user.id))) {
    const right = await personRight(chain, mailOf(user));
    if (right) return { ...found, right };
  }
  if (link) {
    const open = await findLink(link, unlock);
    if (open?.state === 'open' && chain.some(([t, h]) => t === open.type && h === open.hash)) return { ...found, right: 'link', link: open };
  }
  return null;
}

/** Where somebody may put a file or folder, and whose space it takes. '0' is their own Cloud. */
export async function mayPut(user: Person, folderHash: string): Promise<{ folderHash: string; ownerId: string; ownerEmail: string; ownerName: string; depth: number }> {
  if (await onHold(user.id)) throw new Error(ON_HOLD);
  const own = { folderHash: '0', ownerId: user.id, ownerEmail: user.email, ownerName: user.displayName, depth: 0 };
  if (!folderHash || folderHash === '0') return own;
  const at = await reach('folder', folderHash, { user });
  if (!at || (at.right !== 'owner' && at.right !== 'edit') || [at.row, ...at.parents].some((r) => Number(r.trashed))) {
    throw new Error('That folder isn’t there any more, or you can’t put anything in it.');
  }
  return { folderHash, ownerId: at.ownerId, ownerEmail: String(at.row.owner_email), ownerName: String(at.row.owner_name), depth: at.parents.length + 1 };
}

// ─── Links ──────────────────────────────────────────────────────────────────

const ENDED = 'This link has ended.';
const USED_UP = 'This link was already used as often as it may be.';

/** Finds what a link leads to. Null when it was never there, was turned off, or leads to something in the trash. */
export async function findLink(token: string, unlock?: string): Promise<Link | null> {
  if (!isHash(token) || !(await cloudDoors()).links) return null;
  const rule = await one("SELECT * FROM telebey_cloud_share_rules WHERE token = ? AND token != '' LIMIT 1", [token]);
  if (!rule) return null;
  const type: ItemType = rule.item_type === 'folder' ? 'folder' : 'file';
  const item = await one(`SELECT * FROM ${TABLE[type]} WHERE hash = ? AND public_enabled = 1 AND trashed = 0 LIMIT 1`, [String(rule.item_hash)]);
  if (!item || (await onHold(String(item.owner_id)))) return null;
  const parents = await foldersUp(String(item.owner_id), String(type === 'file' ? item.folder_hash : item.parent_hash));
  if (parents.some((p) => Number(p.trashed))) return null;

  const expiresAt = rule.expires_at ? String(rule.expires_at) : null;
  const maxDownloads = rule.max_downloads === null ? null : Number(rule.max_downloads);
  const used = Number(rule.used ?? 0);
  const password = String(item.password_hash ?? '');
  const reason = expiresAt && Date.parse(expiresAt) <= Date.now() ? ENDED : maxDownloads !== null && used >= maxDownloads ? USED_UP : '';
  return {
    token, type, hash: String(item.hash), ownerId: String(item.owner_id), expiresAt, maxDownloads, used, reason,
    state: reason ? 'ended' : password && !isUnlocked(token, password, unlock) ? 'locked' : 'open'
  };
}

/** Counts a download. False when somebody else just took the last one. */
export async function takeOne(link: Link): Promise<boolean> {
  const res = await (await cloudDb()).execute({
    sql: 'UPDATE telebey_cloud_share_rules SET used = used + 1 WHERE token = ? AND (max_downloads IS NULL OR used < max_downloads)',
    args: [link.token]
  });
  return res.rowsAffected === 1;
}

/** The right password gives a ticket that opens this link for 12 hours, until the password changes. */
export async function unlockLink(token: string, password: string): Promise<string | null> {
  const link = await findLink(token);
  if (link?.state !== 'locked') return null;
  const item = await one(`SELECT password_hash FROM ${TABLE[link.type]} WHERE hash = ? LIMIT 1`, [link.hash]);
  return tryPassword(TABLE[link.type], link.hash, String(item?.password_hash ?? ''), password, token);
}

/** A ticket for the right password, null for a wrong one. An older hash is replaced on the way, because only now the password is known. */
export async function tryPassword(table: string, hash: string, stored: string, password: string, what: string): Promise<string | null> {
  if (!(await isPassword(password, stored))) return null;
  if (!isOldHash(stored)) return ticket(what, stored);
  const better = await hashPassword(password);
  const res = await (await cloudDb()).execute({ sql: `UPDATE ${table} SET password_hash = ? WHERE hash = ? AND password_hash = ?`, args: [better, hash, stored] });
  return ticket(what, res.rowsAffected ? better : stored);
}

// ─── Tickets ────────────────────────────────────────────────────────────────

const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

/** Without a secret of its own the server makes one up. Then links with a password have to be unlocked again after a restart. */
const madeUp = randomBytes(32).toString('hex');
const signingKey = () => createHash('sha256').update(`telebey-cloud-links ${process.env.TELEBEY_CLOUD_SIGNING_SECRET?.trim() || sessionSecret() || madeUp}`).digest();

export const ticket = (what: string, passwordHash: string): string => createHmac('sha256', signingKey()).update(`${what} ${passwordHash}`).digest('base64url');
export const isUnlocked = (what: string, passwordHash: string, given: string | undefined): boolean =>
  !!given && !!passwordHash && same(Buffer.from(ticket(what, passwordHash)), Buffer.from(given));
