import { createHmac } from 'node:crypto';
import type { Client, Row } from '@libsql/client';
import { openDb } from './db';
import { fingerprint, markKey } from './vault';

/**
 * What matters for security: who signed in, what was refused, what Admin did, and what the server did about it by itself.
 * Every line holds a seal over itself and the one before it, made with a key that isn't in the database, and the last one is kept once
 * more with a seal of its own. So a line that was changed, removed or slipped in later shows up. The site looks for that every day.
 * The same lines go to the server's output as JSON, for a log system that keeps them somewhere else.
 */

export type Level = 'info' | 'low' | 'medium' | 'high' | 'critical';
export const LEVELS: Level[] = ['info', 'low', 'medium', 'high', 'critical'];

/** What can happen, how bad it is on its own, and how Admin reads it. */
export const EVENTS = {
  'member.signed-in': ['info', 'A customer signed in'],
  'member.new-device': ['low', 'A customer signed in on a new device'],
  'member.signed-out': ['info', 'A customer signed out'],
  'member.ended-devices': ['info', 'A customer signed out other devices'],
  'member.country': ['info', 'A customer turned up in another country'],
  'member.copied': ['medium', 'An old sign-in of a customer was used again, so it was copied. It was ended.'],
  'member.moved': ['medium', 'A sign-in of a customer turned up on another kind of device. It was ended.'],
  'member.email': ['info', 'A customer confirmed an email address'],
  'member.email-guess': ['medium', 'Somebody kept typing wrong codes for an email address'],
  'member.email-taken': ['medium', 'Two accounts use the same email address'],
  'member.key': ['low', 'A customer made a key for programs'],
  'member.flood': ['medium', 'The account of a customer sends far more than a person can'],
  'admin.audit': ['info', 'Something was changed in Admin'],
  'admin.entered': ['info', 'An administrator came in'],
  'admin.new-device': ['medium', 'An administrator came in on a kind of device they never used before'],
  'admin.left': ['info', 'An administrator signed out'],
  'admin.ended': ['medium', 'An administrator signed out somebody else'],
  'admin.wrong-password': ['low', 'A wrong password was typed for Admin'],
  'admin.closed': ['high', 'Too many wrong passwords for one administrator, so new devices have to wait'],
  'admin.wrong-code': ['medium', 'Somebody with the password of an administrator got the second step wrong'],
  'admin.code-guess': ['critical', 'Somebody with the password of an administrator keeps guessing the second step'],
  'admin.moved': ['critical', 'The pass of an administrator turned up on another kind of device. It was ended.'],
  'admin.recovery': ['high', 'An administrator came in with a recovery code'],
  'admin.factor-added': ['medium', 'A second step was added for an administrator'],
  'admin.factor-removed': ['medium', 'A second step of an administrator was removed'],
  'admin.invited': ['medium', 'A setup code was made for a new administrator'],
  'admin.reset': ['high', 'The second step of an administrator was taken away'],
  'admin.not-allowed': ['medium', 'Somebody who isn’t an administrator tried to use Admin'],
  'admin.wrong-link': ['high', 'Admin was asked for something from outside Admin’s own server'],
  'firewall.shut': ['low', 'An address was shut out by the server itself'],
  'firewall.flood': ['medium', 'An address sends far more than a person can'],
  'firewall.brake': ['high', 'So many addresses were shut out at once that the server stopped doing it by itself'],
  'firewall.attack': ['high', 'Far more is refused than on other days'],
  'webhook.wrong-seal': ['medium', 'A report that says it comes from Stripe, Slack or a supplier had a wrong signature'],
  'supplier.low': ['high', 'There is little money left at a supplier of eSIMs'],
  'supplier.empty': ['high', 'A supplier refused an order because there isn’t enough money there'],
  'supplier.failed': ['high', 'A customer paid, and no supplier could deliver'],
  'supplier.keys': ['medium', 'The keys of a supplier were changed in Admin'],
  'cloud.damaged': ['high', 'A file of Cloud isn’t what was stored, so somebody or something changed it. It wasn’t given out.'],
  'data.damaged': ['high', 'Something secret in the database was changed outside the site, so it doesn’t open any more'],
  'backup.good': ['info', 'A backup was made, opened again and checked'],
  'backup.failed': ['medium', 'A backup didn’t work, or it couldn’t be opened again'],
  'backup.late': ['high', 'There is no recent backup that works'],
  'backup.gone': ['critical', 'Backups are gone from the place where they were kept, and the server didn’t remove them'],
  'backup.key': ['high', 'Backups are locked for another key from now on'],
  'backup.restored': ['high', 'The site was put back from a backup'],
  'site.errors': ['high', 'The site goes wrong for many visitors'],
  'site.disk': ['high', 'The disk of the site is almost full'],
  'site.version': ['info', 'The site runs another version than before'],
  'site.changed': ['critical', 'Files of the site itself were changed while it was running'],
  'log.guarded': ['info', 'From here on it also shows when the newest lines of this log are gone'],
  'log.broken': ['critical', 'Lines of this log were changed, removed or slipped in'],
  'alarm.failed': ['medium', 'An alarm didn’t arrive'],
  'incident.opened': ['info', 'The server put events together into an incident'],
  'incident.did': ['info', 'Something was done about an incident'],
  'incident.closed': ['info', 'An incident was closed']
} as const satisfies Record<string, readonly [Level, string]>;
export type EventKind = keyof typeof EVENTS;

export interface EventInput {
  who?: string;
  address?: string;
  country?: string;
  target?: string;
  details?: Record<string, string | number | boolean | null>;
  level?: Level;
}
export interface SecurityEvent {
  n: number;
  at: string;
  kind: string;
  level: Level;
  who: string;
  address: string;
  country: string;
  target: string;
  details: Record<string, unknown>;
  seal: string;
}

let ready: Promise<unknown> | null = null;
async function db(): Promise<Client> {
  const client = await openDb();
  await (ready ??= client.batch(
    [
      `CREATE TABLE IF NOT EXISTS telebey_security_events (
        n INTEGER PRIMARY KEY AUTOINCREMENT,
        at TEXT NOT NULL,
        kind TEXT NOT NULL,
        level TEXT NOT NULL,
        who TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT '',
        target TEXT NOT NULL DEFAULT '',
        details TEXT NOT NULL DEFAULT '{}',
        seal TEXT NOT NULL
      )`,
      'CREATE INDEX IF NOT EXISTS telebey_security_events_kind ON telebey_security_events (kind, at)',
      'CREATE INDEX IF NOT EXISTS telebey_security_events_at ON telebey_security_events (at)',
      'CREATE TABLE IF NOT EXISTS telebey_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
    ],
    'write'
  ).catch((err) => {
    ready = null;
    throw err;
  }));
  return client;
}

const COLUMNS = ['at', 'kind', 'level', 'who', 'address', 'country', 'target', 'details'] as const;
const sealOf = (before: string, values: string[]): string => createHmac('sha256', markKey('security log')).update(JSON.stringify([before, ...values])).digest('base64url');
/** The seal before the oldest line. It moves along when old lines are cleaned up. */
const START = 'security_log_start';
/** The seal of the newest line, sealed itself. Without it, nobody would see that the last lines are gone. */
const END = 'security_log_end';
const endMark = (seal: string): string => `${seal}.${createHmac('sha256', markKey('security log end')).update(seal).digest('base64url')}`;

const listeners: ((event: SecurityEvent) => void | Promise<void>)[] = [];
/** For what has to happen when something turns up, such as an alarm. */
export const onEvent = (fn: (event: SecurityEvent) => void | Promise<void>): void => void listeners.push(fn);

/**
 * Lines stay when a customer is deleted, so no email address goes in. The mark that comes in its place is the same every time, so
 * somebody who knows the address can still find what belongs to it.
 */
export const veil = (text: string): string => text.replace(/[^\s@,;:<>()“”"']+@[^\s@,;:<>()“”"']+\.[^\s@,;:<>()“”"'.]+/g, (email) => `‹${fingerprint('addresses in the log', email.toLowerCase()).slice(0, 10)}›`);

let line: Promise<unknown> = Promise.resolve();
/** Writes it down. Never throws: a full disk must not stop a customer. Lines go in one by one, because each holds the seal of the one before. */
export function note(kind: EventKind, input: EventInput = {}): Promise<void> {
  const at = new Date().toISOString();
  const level = input.level ?? EVENTS[kind][0];
  const details = Object.fromEntries(Object.entries(input.details ?? {}).slice(0, 12).map(([k, v]) => [k, typeof v === 'string' ? veil(v).slice(0, 300) : v]));
  const values = [at, kind, level, input.who ?? '', input.address ?? '', input.country ?? '', veil(input.target ?? '').slice(0, 300), JSON.stringify(details)];
  const next = line.then(async () => {
    const client = await db();
    for (let go = 0; go < 20; go++) {
      const { seal: before, whole, guarded } = await lastLine(client);
      const seal = sealOf(before, values);
      const [res] = await client.batch(
        [
          {
            // Only when nobody else added a line in the meantime, such as a second server on the same database.
            sql: `INSERT INTO telebey_security_events (${COLUMNS.join(', ')}, seal) SELECT ${COLUMNS.map(() => '?').join(', ')}, ? WHERE ${LAST_SEAL} = ?`,
            args: [...values, seal, before]
          },
          { sql: 'INSERT INTO telebey_meta (key, value) SELECT ?, ? WHERE changes() = 1 ON CONFLICT(key) DO UPDATE SET value = excluded.value', args: [END, endMark(seal)] }
        ],
        'write'
      );
      if (!res.rowsAffected) continue;
      const event: SecurityEvent = { n: Number(res.lastInsertRowid), at, kind, level, who: values[3], address: values[4], country: values[5], target: values[6], details, seal };
      // From here on the last line fits again, so this is the moment to say it.
      if (!whole && kind !== 'log.broken') void note('log.broken', { target: `line ${event.n}`, details: { what: 'The lines before this one are gone.' } });
      if (!guarded && kind !== 'log.guarded') void note('log.guarded');
      if (level !== 'info') console.warn(JSON.stringify({ log: 'telebey-security', ...event, text: EVENTS[kind][1] }));
      else console.info(JSON.stringify({ log: 'telebey-security', ...event }));
      for (const fn of listeners) void Promise.resolve().then(() => fn(event)).catch((err) => console.error('[security]', err));
      return;
    }
    throw new Error('The security log is too busy.');
  });
  line = next.catch((err) => console.error('[security] could not write to the log', kind, err));
  return line as Promise<void>;
}

const LAST_SEAL = `COALESCE((SELECT seal FROM telebey_security_events ORDER BY n DESC LIMIT 1), (SELECT value FROM telebey_meta WHERE key = '${START}'), '')`;
/** `guarded`: a line says that there is a mark at the end. A log from before that has none yet, and nothing is wrong with it. */
async function lastLine(client: Client): Promise<{ seal: string; whole: boolean; guarded: boolean }> {
  const r = (await client.execute({
    sql: `SELECT ${LAST_SEAL} AS seal, (SELECT value FROM telebey_meta WHERE key = ?) AS mark, EXISTS (SELECT 1 FROM telebey_security_events WHERE kind = 'log.guarded') AS guarded`,
    args: [END]
  })).rows[0];
  const seal = String(r.seal);
  return { seal, whole: r.mark === null ? !seal || !r.guarded : r.mark === endMark(seal), guarded: !!r.guarded };
}

/** Waits until everything so far is written. */
export const written = (): Promise<unknown> => line;

const toEvent = (r: Row): SecurityEvent => ({
  n: Number(r.n), at: String(r.at), kind: String(r.kind), level: String(r.level) as Level, who: String(r.who), address: String(r.address),
  country: String(r.country), target: String(r.target), details: JSON.parse(String(r.details)) as Record<string, unknown>, seal: String(r.seal)
});

export interface EventFilter {
  /** How the kind starts, such as `admin.` */
  kind?: string;
  kinds?: string[];
  levels?: Level[];
  who?: string;
  address?: string;
  target?: string;
  before?: number;
  since?: string;
  until?: string;
  limit?: number;
}
export async function listEvents(f: EventFilter = {}): Promise<SecurityEvent[]> {
  const where: string[] = [];
  const args: (string | number)[] = [];
  const add = (sql: string, ...values: (string | number)[]) => { where.push(sql); args.push(...values); };
  if (f.kind) add('kind LIKE ?', `${f.kind.replace(/[%_]/g, '')}%`);
  if (f.kinds) add(`kind IN (${f.kinds.map(() => '?').join(', ')})`, ...f.kinds);
  if (f.levels?.length) add(`level IN (${f.levels.map(() => '?').join(', ')})`, ...f.levels);
  if (f.who) add('who = ?', f.who);
  if (f.address) add('address = ?', f.address);
  if (f.target) add('target = ?', f.target);
  if (f.before) add('n < ?', f.before);
  if (f.since) add('at >= ?', f.since);
  if (f.until) add('at <= ?', f.until);
  const res = await (await db()).execute({
    sql: `SELECT * FROM telebey_security_events ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY n DESC LIMIT ?`,
    args: [...args, Math.min(Math.max(1, f.limit ?? 100), 10_000)]
  });
  return res.rows.map(toEvent);
}

/** How Admin reads a line. */
export const textOf = (kind: string): string => EVENTS[kind as EventKind]?.[1] ?? kind;
/** What happened since then and how often, the worst first. */
export async function countKinds(since: string): Promise<{ kind: string; text: string; level: Level; n: number }[]> {
  const { rows } = await (await db()).execute({ sql: 'SELECT kind, COUNT(*) AS n FROM telebey_security_events WHERE at >= ? GROUP BY kind', args: [since] });
  const found = rows.map((r) => ({ kind: String(r.kind), text: textOf(String(r.kind)), level: (EVENTS[String(r.kind) as EventKind]?.[0] ?? 'info') as Level, n: Number(r.n) }));
  return found.sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level) || b.n - a.n);
}

export interface LogCheck { lines: number; since: string | null; broken: { n: number; at: string }[]; endGone: boolean }
/** Reads the whole log and says where lines were changed, removed or slipped in. */
export async function checkLog(): Promise<LogCheck> {
  await written();
  const client = await db();
  let before = String((await client.execute({ sql: 'SELECT value FROM telebey_meta WHERE key = ?', args: [START] })).rows[0]?.value ?? '');
  const found: LogCheck = { lines: 0, since: null, broken: [], endGone: false };
  for (let last = 0; ; ) {
    const rows = (await client.execute({ sql: 'SELECT * FROM telebey_security_events WHERE n > ? ORDER BY n LIMIT 1000', args: [last] })).rows;
    if (!rows.length) break;
    for (const r of rows) {
      found.since ??= String(r.at);
      if (String(r.seal) !== sealOf(before, COLUMNS.map((c) => String(r[c]))) && found.broken.length < 100) found.broken.push({ n: Number(r.n), at: String(r.at) });
      // The next one is judged by the line that is there now, so one wrong line doesn't make all the others wrong.
      before = String(r.seal);
      last = Number(r.n);
      found.lines++;
    }
  }
  found.endGone = !(await lastLine(client)).whole;
  return found;
}

/** Old lines go, because they say who was where. The seal of the last one that went stays, so the rest can still be checked. */
export function dropEventsBefore(at: string): Promise<number> {
  const next = line.then(async () => {
    const client = await db();
    const last = (await client.execute({ sql: 'SELECT n, seal FROM telebey_security_events WHERE at < ? ORDER BY n DESC LIMIT 1', args: [at] })).rows[0];
    if (!last) return 0;
    const [, res] = await client.batch(
      [
        { sql: 'INSERT INTO telebey_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', args: [START, String(last.seal)] },
        { sql: 'DELETE FROM telebey_security_events WHERE n <= ?', args: [Number(last.n)] }
      ],
      'write'
    );
    return res.rowsAffected;
  });
  line = next.catch((err) => console.error('[security]', err));
  return next;
}
