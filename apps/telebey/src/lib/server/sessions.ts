import { createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Client, InValue, Row } from '@libsql/client';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import type { VerifiedLogin } from '@authic/login-server';
import { secureCookies, sessionSecret, toAuthenticSessionUser } from './authenticSession';
import { closeCloudStreams } from './cloudEvents';
import { openDb } from './db';
import { deviceKind, deviceLabel, deviceName } from './device';
import { visitor } from './limit';
import { notify } from './notices';
import { emailTables, startEmail, sureSql } from './ownEmail';
import { note } from './securityLog';
import { notifyNewSignup } from './slack/client';

/**
 * Who is signed in, and on which phones and computers. Every sign-in is a line in the database, so somebody can see them all and
 * end one, and signing out really ends it.
 *
 * The cookie is renewed every ten minutes, and the one before stops working once the new one is used. So a copied cookie gives
 * itself away: sooner or later either the thief or the owner shows up with an old one, and then that sign-in ends for both.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const RENEW_AFTER = 10 * MINUTE;
/** On a slow connection, pictures that a page asked for earlier still come in with the cookie from before. */
const OVERLAP = 5 * MINUTE;
const UNUSED_FOR = 14 * DAY;
const LONGEST = 30 * DAY;
const SEEN_EVERY = 5 * MINUTE;
/** Another server on the same database can end a sign-in too. */
const TRUST_MEMORY = 30_000;

type Why = 'signed-out' | 'ended' | 'copied' | 'moved' | 'unused' | 'old' | 'deleted' | 'admin' | 'alarm';
interface Session {
  id: string;
  userId: string;
  email: string;
  sure: boolean;
  login: VerifiedLogin;
  salt: string;
  round: number;
  roundAt: number;
  /** When the newest cookie was used for the first time. Null: the phone may not have received it. */
  usedAt: number | null;
  kind: string;
  app: string;
  system: string;
  address: string;
  country: string;
  createdAt: number;
  seenAt: number;
  endedAt: number | null;
  readAt: number;
}

/** A name that starts like this can only be set by this very site over https. */
const cookieName = (): string => (secureCookies() ? '__Host-telebey_session' : 'diraco_authentic_session');
const LOOKS = /^([\w-]{24})\.(\d{1,9})\.([\w-]{43})$/;

let ready: Promise<unknown> | null = null;
async function db(): Promise<Client> {
  const client = await openDb();
  await (ready ??= (async () => {
    await client.batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          email TEXT NOT NULL DEFAULT '',
          login_json TEXT NOT NULL,
          salt TEXT NOT NULL,
          round INTEGER NOT NULL DEFAULT 1,
          round_at TEXT NOT NULL,
          used_at TEXT,
          kind TEXT NOT NULL DEFAULT '',
          app TEXT NOT NULL DEFAULT '',
          system TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          country TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          seen_at TEXT NOT NULL,
          ended_at TEXT,
          why TEXT NOT NULL DEFAULT ''
        )`,
        'CREATE INDEX IF NOT EXISTS telebey_sessions_user ON telebey_sessions (user_id, seen_at)'
      ],
      'write'
    );
    await emailTables(client);
  })().catch((err) => {
    ready = null;
    throw err;
  }));
  return client;
}
const run = async (sql: string, args: InValue[]) => (await db()).execute({ sql, args });
const iso = (time: number): string => new Date(time).toISOString();

const memory = new Map<string, Session>();
const time = (value: unknown): number | null => (value ? Date.parse(String(value)) : null);
const toSession = (r: Row): Session => ({
  id: String(r.id), userId: String(r.user_id), email: String(r.email), sure: !!r.sure, login: JSON.parse(String(r.login_json)) as VerifiedLogin,
  salt: String(r.salt), round: Number(r.round), roundAt: Date.parse(String(r.round_at)), usedAt: time(r.used_at), kind: String(r.kind), app: String(r.app),
  system: String(r.system), address: String(r.address), country: String(r.country), createdAt: Date.parse(String(r.created_at)),
  seenAt: Date.parse(String(r.seen_at)), endedAt: time(r.ended_at), readAt: Date.now()
});

async function read(id: string, fresh = false): Promise<Session | null> {
  const known = memory.get(id);
  if (known && !fresh && Date.now() - known.readAt < TRUST_MEMORY) return known;
  const row = (await run(`SELECT s.*, ${sureSql('s.user_id', 's.email')} AS sure FROM telebey_sessions s WHERE s.id = ?`, [id])).rows[0];
  if (!row) {
    memory.delete(id);
    return null;
  }
  // The same object, because several questions at once may be holding it.
  const session = known ? Object.assign(known, toSession(row)) : toSession(row);
  if (memory.size > 20_000) for (const [key, s] of memory) if (Date.now() - s.readAt > TRUST_MEMORY) memory.delete(key);
  memory.set(id, session);
  return session;
}

let signing: { secret: string; key: Buffer } | null = null;
/** Making a cookie takes both SESSION_SECRET and the line in the database. */
function proof(s: Session, round: number): string {
  const secret = sessionSecret();
  if (!secret) throw new Error('SESSION_SECRET is not configured (at least 32 characters).');
  if (signing?.secret !== secret) signing = { secret, key: Buffer.from(hkdfSync('sha256', secret, 'telebey', 'member sessions', 32)) };
  return createHmac('sha256', signing.key).update(`${s.id}.${round}.${s.salt}`).digest('base64url');
}
const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

function give(cookies: Cookies, s: Session): void {
  cookies.set(cookieName(), `${s.id}.${s.round}.${proof(s, s.round)}`, {
    path: '/', httpOnly: true, sameSite: 'lax', secure: secureCookies(),
    maxAge: Math.max(0, Math.floor(Math.min(UNUSED_FOR, s.createdAt + LONGEST - Date.now()) / 1000))
  });
}
const forget = (cookies: Cookies): void => cookies.delete(cookieName(), { path: '/', secure: secureCookies() });

const userOf = (s: Session): App.SessionUser => ({ ...toAuthenticSessionUser(s.login), sure: s.sure, session: s.id });

/** The person behind this request, or null. Also renews the cookie when it is time. */
export async function signedIn(event: RequestEvent): Promise<App.SessionUser | null> {
  const [, id, n, given] = LOOKS.exec(event.cookies.get(cookieName()) ?? '') ?? [];
  if (!id || !sessionSecret()) return null;
  const round = Number(n);
  let s = await read(id);
  if (s && round > s.round) s = await read(id, true);
  if (!s || s.endedAt !== null || !same(given, proof(s, round))) {
    forget(event.cookies);
    return null;
  }

  const now = Date.now();
  if (now - s.createdAt > LONGEST || now - s.seenAt > UNUSED_FOR) return stop(event, s, now - s.createdAt > LONGEST ? 'old' : 'unused');
  const older = round < s.round;
  if (older && (round < s.round - 1 || (s.usedAt !== null && now - s.usedAt > OVERLAP))) return stop(event, s, 'copied');
  const kind = deviceKind(event.request.headers.get('user-agent'));
  if (s.kind && kind && s.kind !== kind) return stop(event, s, 'moved');

  if (!older && s.usedAt === null) {
    s.usedAt = now;
    await run('UPDATE telebey_sessions SET used_at = ? WHERE id = ? AND round = ? AND used_at IS NULL', [iso(now), s.id, round]);
  }
  if (now - s.seenAt > SEEN_EVERY) {
    s.seenAt = now;
    s.address = visitor(event).ip;
    await run('UPDATE telebey_sessions SET seen_at = ?, address = ? WHERE id = ?', [iso(now), s.address, s.id]);
  }
  if (!older && now - s.roundAt > RENEW_AFTER) await renew(s);
  // Also after a lost answer: then the phone still has the one before.
  if (round < s.round) give(event.cookies, s);
  return userOf(s);
}

const renewing = new Map<string, Promise<void>>();
/** Once, however many questions come in at the same moment. They all get the same new cookie. */
function renew(s: Session): Promise<void> {
  const busy = renewing.get(s.id);
  if (busy) return busy;
  const job = (async () => {
    await run('UPDATE telebey_sessions SET round = round + 1, round_at = ?, used_at = NULL WHERE id = ? AND round = ?', [iso(Date.now()), s.id, s.round]);
    await read(s.id, true);
  })().finally(() => renewing.delete(s.id));
  renewing.set(s.id, job);
  return job;
}

async function stop(event: RequestEvent, s: Session, why: Why): Promise<null> {
  forget(event.cookies);
  if (!(await end(s.id, why)) || (why !== 'copied' && why !== 'moved')) return null;
  const now = deviceName(event.request.headers.get('user-agent'));
  void note(why === 'copied' ? 'member.copied' : 'member.moved', {
    who: s.userId, address: visitor(event).ip,
    details: { device: deviceLabel(s), 'first address': s.address, 'now on': deviceLabel(now) }
  });
  void notify({ userId: s.userId, userEmail: s.sure ? s.email : '' }, 'stopped', { device: deviceLabel(s) }, `stopped:${s.id}`).catch((err) => console.error('[sessions]', err));
  return null;
}

async function end(id: string, why: Why): Promise<boolean> {
  const res = await run('UPDATE telebey_sessions SET ended_at = ?, why = ? WHERE id = ? AND ended_at IS NULL', [iso(Date.now()), why, id]);
  const s = memory.get(id);
  if (s) s.endedAt ??= Date.now();
  if (s) closeCloudStreams(s.userId);
  return res.rowsAffected === 1;
}

/** After AUTHENTIC said who it is. */
export async function startSession(event: RequestEvent, login: VerifiedLogin, country: string): Promise<App.SessionUser> {
  const user = toAuthenticSessionUser(login);
  const agent = event.request.headers.get('user-agent');
  const device = deviceName(agent);
  const now = Date.now();
  const s: Session = {
    id: randomBytes(18).toString('base64url'), userId: user.id, email: user.email, sure: false, login: {
      subject: login.subject, email: login.email ?? null, channel: login.channel, deviceName: login.deviceName, approvedAt: login.approvedAt
    },
    salt: randomBytes(18).toString('base64url'), round: 1, roundAt: now, usedAt: null, kind: deviceKind(agent), ...device,
    address: visitor(event).ip, country, createdAt: now, seenAt: now, endedAt: null, readAt: now
  };

  const earlier = (await run('SELECT kind, app, system FROM telebey_sessions WHERE user_id = ?', [user.id])).rows;
  const isNew = earlier.length > 0 && !earlier.some((r) => r.kind === s.kind && r.app === s.app && r.system === s.system);
  await run(
    `INSERT INTO telebey_sessions (id, user_id, email, login_json, salt, round, round_at, used_at, kind, app, system, address, country, created_at, seen_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
    [s.id, s.userId, s.email, JSON.stringify(s.login), s.salt, iso(now), s.kind, s.app, s.system, s.address, s.country, iso(now), iso(now)]
  );
  s.sure = await startEmail(user, s.address);
  memory.set(s.id, s);
  // Whoever was signed in here before isn't any more.
  await endHere(event, false);
  give(event.cookies, s);
  void note(isNew ? 'member.new-device' : 'member.signed-in', { who: s.userId, address: s.address, country, details: { device: deviceLabel(s), channel: login.channel } });
  if (!earlier.length) void notifyNewSignup({ id: user.id, country }).catch((err) => console.error('[slack]', err));
  if (isNew) await notify({ userId: s.userId, userEmail: s.sure ? s.email : '' }, 'signin', { device: deviceLabel(s) }, `signin:${s.id}`);
  return userOf(s);
}

/** Signs out this phone or computer. */
export async function endHere(event: RequestEvent, clear = true): Promise<void> {
  const [, id, n, given] = LOOKS.exec(event.cookies.get(cookieName()) ?? '') ?? [];
  if (clear) forget(event.cookies);
  const s = id ? await read(id, true) : null;
  if (!s || s.endedAt !== null || !same(given, proof(s, Number(n)))) return;
  if (await end(s.id, 'signed-out')) void note('member.signed-out', { who: s.userId, address: visitor(event).ip, details: { device: deviceLabel(s) } });
}

/** Where they are now, by two letters. People travel, and a phone abroad can hop between countries all day, so this is only written down. */
export async function seenIn(sessionId: string, country: string, event: RequestEvent): Promise<void> {
  const s = memory.get(sessionId);
  if (!s || !country || s.country === country) return;
  const from = s.country;
  s.country = country;
  await run('UPDATE telebey_sessions SET country = ? WHERE id = ?', [country, s.id]);
  if (from) void note('member.country', { who: s.userId, address: visitor(event).ip, country, details: { from, device: deviceLabel(s) } });
}

// ─── The list ───────────────────────────────────────────────────────────────

export interface Device {
  id: string;
  app: string;
  system: string;
  country: string;
  signedInAt: string;
  seenAt: string;
  /** The one that asks. */
  here: boolean;
}
const publicId = (id: string): string => createHash('sha256').update(id).digest('base64url').slice(0, 16);

const open = async (userId: string) =>
  (await run('SELECT * FROM telebey_sessions WHERE user_id = ? AND ended_at IS NULL AND seen_at > ? AND created_at > ? ORDER BY seen_at DESC', [
    userId, iso(Date.now() - UNUSED_FOR), iso(Date.now() - LONGEST)
  ])).rows;

export const listDevices = async (userId: string, here = ''): Promise<Device[]> =>
  (await open(userId)).map((r) => ({
    id: publicId(String(r.id)), app: String(r.app), system: String(r.system), country: String(r.country), signedInAt: String(r.created_at),
    seenAt: String(r.seen_at), here: r.id === here
  })).sort((a, b) => Number(b.here) - Number(a.here));

/** Ends one of them, or with `id` empty all of them but `keep`. */
/** To keep with an incident: the last sign-ins, also the ones that are over. */
export async function lastSignIns(userId: string): Promise<string[]> {
  const { rows } = await run('SELECT * FROM telebey_sessions WHERE user_id = ? ORDER BY seen_at DESC LIMIT 20', [userId]);
  return rows.map((r) => [
    `${r.created_at} ${deviceLabel({ app: String(r.app), system: String(r.system) })}, last seen ${r.seen_at}`, r.address && `at ${r.address}`, r.country && `in ${r.country}`, r.ended_at && `ended ${r.ended_at} (${r.why})`
  ].filter(Boolean).join(' '));
}

export async function endDevices(userId: string, { id = '', keep = '', why = 'ended' as Why } = {}): Promise<number> {
  let n = 0;
  for (const r of await open(userId)) {
    if (r.id !== keep && (!id || publicId(String(r.id)) === id) && (await end(String(r.id), why))) n++;
  }
  if (n) closeCloudStreams(userId);
  return n;
}

/** After their email address is confirmed, so they don't have to sign in again. */
export function nowSure(userId: string, email: string): void {
  for (const s of memory.values()) if (s.userId === userId && s.email === email) s.sure = true;
}

/** For a customer who is deleted. */
export async function deleteDevices(userId: string): Promise<void> {
  await endDevices(userId, { why: 'deleted' });
  await run('DELETE FROM telebey_sessions WHERE user_id = ?', [userId]);
}

/** The accounts that signed in with an address lately. */
export const whoSignedInWith = async (email: string): Promise<string[]> =>
  (await run('SELECT DISTINCT user_id FROM telebey_sessions WHERE lower(email) = ?', [email])).rows.map((r) => String(r.user_id));

/** Ended ones stay for a while, because they say where somebody got in. */
export async function dropOldSessions(): Promise<number> {
  const before = iso(Date.now() - 90 * DAY);
  return (await run('DELETE FROM telebey_sessions WHERE seen_at < ? OR ended_at < ?', [before, before])).rowsAffected;
}
