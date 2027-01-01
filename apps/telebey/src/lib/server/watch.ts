import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readdirSync, statfsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import type { RequestEvent } from '@sveltejs/kit';
import { building, dev } from '$app/environment';
import { backupState } from './backup';
import { openDb } from './db';
import { countMinute } from './firewall';
import { startIncidents } from './incidents';
import { tooManyBy, visitor } from './limit';
import { dataDir } from './places';
import { checkLog, note, type LogCheck } from './securityLog';

/** Looks by the clock at what doesn't turn up by itself: the log, the files of the site, the disk, the backups and what was refused. */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const GB = 1024 ** 3;

const once = (what: string, hours: number): boolean => !tooManyBy('the site', what, 1, hours);

// ─── The files of the site ──────────────────────────────────────────────────

/** The folder that `pnpm build` made, or null when somebody works on the site. */
function ownFolder(): string | null {
  const path = resolve(process.argv[1] ?? '');
  const dir = [path, dirname(path)].find((d) => existsSync(join(d, 'handler.js')));
  return dev || !dir ? null : dir;
}
const hashOf = async (path: string): Promise<string> => {
  const h = createHash('sha256');
  for await (const piece of createReadStream(path)) h.update(piece as Buffer);
  return h.digest('hex');
};
async function filesOf(dir: string): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const path = join(f.parentPath, f.name);
    found.set(relative(dir, path), await hashOf(path).catch(() => ''));
  }
  return found;
}
const versionOf = (files: Map<string, string>): string => createHash('sha256').update(JSON.stringify([...files].sort(([a], [b]) => (a < b ? -1 : 1)))).digest('hex').slice(0, 12);

let own: Map<string, string> | null = null;
let version = '';
/** Nobody has any reason to change them while the site runs. A new version comes with a new start. */
async function lookAtFiles(): Promise<void> {
  const dir = ownFolder();
  if (!dir) return;
  const now = await filesOf(dir);
  const before = own;
  own = now;
  if (!before) {
    version = versionOf(now);
    const db = await openDb();
    await db.execute('CREATE TABLE IF NOT EXISTS telebey_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    const last = (await db.execute("SELECT value FROM telebey_meta WHERE key = 'site_version'")).rows[0]?.value;
    if (last === version) return;
    await db.execute({ sql: "INSERT INTO telebey_meta (key, value) VALUES ('site_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", args: [version] });
    return note('site.version', { target: version, details: { files: now.size, before: String(last ?? '') } });
  }
  const changed = [...new Set([...before.keys(), ...now.keys()])].filter((f) => before.get(f) !== now.get(f));
  if (changed.length) await note('site.changed', { target: versionOf(now), details: { files: changed.length, names: changed.slice(0, 8).join(', ') } });
}
/** Which build this is. Two servers with the same number run exactly the same files. */
export const siteVersion = (): string => version;

// ─── The log ────────────────────────────────────────────────────────────────

let looked: (LogCheck & { checkedAt: string }) | null = null;
const KNOWN = 'security_log_broken';
/** Says every wrong line once. It stays wrong, and nobody needs to hear that every day. */
export async function lookAtLog(): Promise<LogCheck & { checkedAt: string }> {
  const found = await checkLog();
  looked = { ...found, checkedAt: new Date().toISOString() };
  const db = await openDb();
  const known = new Set<number>(JSON.parse(String((await db.execute({ sql: 'SELECT value FROM telebey_meta WHERE key = ?', args: [KNOWN] })).rows[0]?.value ?? '[]')) as number[]);
  const news = found.broken.filter((b) => !known.has(b.n));
  if (news.length) {
    await db.execute({ sql: 'INSERT INTO telebey_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', args: [KNOWN, JSON.stringify(found.broken.map((b) => b.n))] });
    await note('log.broken', { target: `line ${news[0].n}`, details: { lines: news.length, 'the first is from': news[0].at } });
  }
  // The next line in the log says that lines at the end are gone, see note(). This is that line.
  if (found.endGone) await note('log.broken', { target: 'the last lines', details: { what: 'The newest lines are gone.' } });
  return looked;
}
export const logState = async (): Promise<LogCheck & { checkedAt: string }> => looked ?? lookAtLog();

// ─── The rest ───────────────────────────────────────────────────────────────

export function diskState(): { free: number; size: number; low: boolean } {
  const { bavail, blocks, bsize } = statfsSync(dataDir());
  const free = bavail * bsize;
  const size = blocks * bsize;
  return { free, size, low: free < Math.min(2 * GB, size * 0.1) };
}
async function lookAtDisk(): Promise<void> {
  const { free, low } = diskState();
  if (low && once('disk', 24)) await note('site.disk', { details: { 'megabytes left': Math.round(free / 1024 ** 2) } });
}

const startedAt = Date.now();
async function lookAtBackups(): Promise<void> {
  const b = await backupState();
  // Right after the start there may simply have been no time yet.
  if (!b.localDb || !b.places.length || !b.key || !b.late || Date.now() - startedAt < 2 * b.hours * HOUR) return;
  if (once('backups', 24)) await note('backup.late', { details: { 'last good one': b.lastGood ?? 'never' } });
}

/** For calls that say they come from Stripe, Slack or a supplier, and can't prove it. Without any signature somebody only looks around. */
export function wrongSeal(event: RequestEvent, from: string): void {
  if (![...event.request.headers.keys()].some((name) => name.includes('signature'))) return;
  if (!tooManyBy(from, 'wrong seal', 20)) void note('webhook.wrong-seal', { address: visitor(event).ip, target: from });
}

let started = false;
export function startWatch(): void {
  if (building || started) return;
  started = true;
  startIncidents();
  const go = (what: () => Promise<unknown>) => () => void what().catch((err) => console.error('[watch]', err));
  const every = (ms: number, what: () => Promise<unknown>, first = ms) => {
    setTimeout(go(what), first).unref();
    setInterval(go(what), ms).unref();
  };
  every(MINUTE, countMinute);
  every(HOUR, lookAtFiles, 5_000);
  every(15 * MINUTE, lookAtDisk, MINUTE);
  every(15 * MINUTE, lookAtBackups);
  every(24 * HOUR, lookAtLog, 2 * MINUTE);
}
