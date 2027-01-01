import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Client, InStatement, InValue } from '@libsql/client';
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON, type WebAuthnCredential
} from '@simplewebauthn/server';
import { renderSVG } from 'uqr';
import { siteUrl } from './authenticSession';
import { openDb } from './db';
import { deviceKind, deviceLabel, deviceName } from './device';
import { tooManyBy } from './limit';
import { note } from './securityLog';
import { administratorAt } from './shutOut';
import { fingerprint, seal, unseal } from './vault';

/**
 * The second step for everybody who uses Admin. The password is checked by Arabic Diraco, and that alone opens nothing: a passkey
 * or a code from an app has to come after it, and that gives a pass. A pass lasts one working day, ends after half an hour without
 * using it, and belongs to one kind of device. For what can do real harm the second step has to be from the last ten minutes.
 *
 * Somebody with only a password can't set up a second step either. That takes a setup code: the first one is in the log of this
 * server, the next ones come from an administrator who is already in.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const LONGEST = 12 * HOUR;
const UNUSED_FOR = 30 * MINUTE;
const FRESH_FOR = 10 * MINUTE;
const TICKET_FOR = 5 * MINUTE;
const INVITE_FOR = 24 * HOUR;
const MOST_WRONG = 10;
const RECOVERY_CODES = 10;

export type Kind = 'passkey' | 'app';
/** Where a question comes from, as Admin's own server tells it. */
export interface From { address: string; agent: string }

/** With `code`, Admin knows what to show. */
export class DoorError extends Error {
  constructor(message: string, readonly status = 400, readonly code = '') {
    super(message);
  }
}

let ready: Promise<unknown> | null = null;
async function db(): Promise<Client> {
  const client = await openDb();
  await (ready ??= client.batch(
    [
      `CREATE TABLE IF NOT EXISTS telebey_admin_people (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, admin INTEGER NOT NULL, seen_at TEXT NOT NULL,
        wrong INTEGER NOT NULL DEFAULT 0, wrong_since TEXT NOT NULL DEFAULT ''
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_admin_factors (
        id TEXT PRIMARY KEY, admin_id TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL,
        public_key TEXT NOT NULL DEFAULT '', transports TEXT NOT NULL DEFAULT '', counter INTEGER NOT NULL DEFAULT 0,
        secret TEXT NOT NULL DEFAULT '', last_step INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL, used_at TEXT
      )`,
      'CREATE INDEX IF NOT EXISTS telebey_admin_factors_admin ON telebey_admin_factors (admin_id)',
      'CREATE TABLE IF NOT EXISTS telebey_admin_recovery (code TEXT PRIMARY KEY, admin_id TEXT NOT NULL)',
      `CREATE TABLE IF NOT EXISTS telebey_admin_passes (
        id TEXT PRIMARY KEY, admin_id TEXT NOT NULL, secret TEXT NOT NULL, how TEXT NOT NULL, kind TEXT NOT NULL,
        device TEXT NOT NULL, address TEXT NOT NULL, created_at TEXT NOT NULL, confirmed_at TEXT NOT NULL, seen_at TEXT NOT NULL,
        ended_at TEXT, why TEXT NOT NULL DEFAULT ''
      )`,
      'CREATE INDEX IF NOT EXISTS telebey_admin_passes_admin ON telebey_admin_passes (admin_id, seen_at)',
      'CREATE TABLE IF NOT EXISTS telebey_admin_tickets (id TEXT PRIMARY KEY, admin_id TEXT NOT NULL, what TEXT NOT NULL, data TEXT NOT NULL, ends_at TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS telebey_admin_invites (code TEXT PRIMARY KEY, made_by TEXT NOT NULL, made_at TEXT NOT NULL, ends_at TEXT NOT NULL, used_by TEXT, used_at TEXT)',
      'CREATE TABLE IF NOT EXISTS telebey_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
    ],
    'write'
  ).catch((err) => {
    ready = null;
    throw err;
  }));
  return client;
}
const run = async (sql: string, args: InValue[] = []) => (await db()).execute({ sql, args });
const iso = (time = Date.now()): string => new Date(time).toISOString();
const setting = (name: string): string => process.env[name]?.trim() ?? '';
const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Admin's own address, because a passkey belongs to one website. Null when it isn't set yet on the live site. */
export function adminOrigin(): URL | null {
  const text = setting('ADMIN_ORIGIN') || (siteUrl().startsWith('https://') ? '' : 'http://localhost:3001');
  try { return text ? new URL(text) : null; } catch { return null; }
}

// ─── Codes that people type over ────────────────────────────────────────────

/** Without letters and numbers that look alike. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const typed = (length: number): string => [...randomBytes(length)].map((b) => LETTERS[b % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
const plain = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(bytes: Buffer): string {
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  return bits.match(/.{1,5}/g)!.map((five) => BASE32[parseInt(five.padEnd(5, '0'), 2)]).join('');
}
const STEP = 30_000;
/** The six numbers an app shows, by RFC 6238. */
function numbersAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', secret).update(counter).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
/** Which moment a code belongs to. Clocks may be half a minute apart. Zero: none. */
function stepOf(secret: Buffer, code: string): number {
  const now = Math.floor(Date.now() / STEP);
  return [now, now - 1, now + 1].find((step) => same(numbersAt(secret, step), code)) ?? 0;
}

// ─── Passes ─────────────────────────────────────────────────────────────────

const PASS = /^([\w-]{16})\.([\w-]{43})$/;
const passHash = (id: string, secret: string): string => fingerprint('admin passes', `${id} ${secret}`);

async function givePass(who: App.Staff, how: string, from: From): Promise<string> {
  const id = randomBytes(12).toString('base64url');
  const secret = randomBytes(32).toString('base64url');
  const device = deviceLabel(deviceName(from.agent));
  const kind = deviceKind(from.agent);
  const known = (await run('SELECT 1 FROM telebey_admin_passes WHERE admin_id = ?1 AND kind = ?2 LIMIT 1', [who.id, kind])).rows.length > 0;
  const other = (await run('SELECT 1 FROM telebey_admin_passes WHERE admin_id = ? LIMIT 1', [who.id])).rows.length > 0;
  await run('INSERT INTO telebey_admin_passes (id, admin_id, secret, how, kind, device, address, created_at, confirmed_at, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?8, ?8, ?8)', [
    id, who.id, passHash(id, secret), how, kind, device, from.address, iso()
  ]);
  await run('UPDATE telebey_admin_people SET wrong = 0 WHERE id = ?', [who.id]);
  void note(other && !known ? 'admin.new-device' : 'admin.entered', { who: who.name, address: from.address, details: { device, how } });
  return `${id}.${secret}`;
}

/** `inside` may look and work. `fresh` may also do what can't be undone. */
export async function checkPass(who: App.Staff, value: string | null, from: From): Promise<'outside' | 'inside' | 'fresh'> {
  const [, id, secret] = PASS.exec(value ?? '') ?? [];
  if (!id) return 'outside';
  const p = (await run('SELECT * FROM telebey_admin_passes WHERE id = ? AND ended_at IS NULL', [id])).rows[0];
  if (!p || p.admin_id !== who.id || !same(String(p.secret), passHash(id, secret))) return 'outside';
  const now = Date.now();
  const seen = Date.parse(String(p.seen_at));
  if (now - Date.parse(String(p.created_at)) > LONGEST || now - seen > UNUSED_FOR) {
    await endPass(id, 'old');
    return 'outside';
  }
  const kind = deviceKind(from.agent);
  if (p.kind && kind && p.kind !== kind) {
    await endPass(id, 'moved');
    void note('admin.moved', { who: who.name, address: from.address, details: { device: String(p.device), 'now on': deviceLabel(deviceName(from.agent)), 'first address': String(p.address) } });
    return 'outside';
  }
  administratorAt(from.address);
  if (now - seen > MINUTE) await run("UPDATE telebey_admin_passes SET seen_at = ?, address = COALESCE(NULLIF(?, ''), address) WHERE id = ?", [iso(now), from.address, id]);
  return now - Date.parse(String(p.confirmed_at)) <= FRESH_FOR ? 'fresh' : 'inside';
}
const endPass = async (id: string, why: string): Promise<boolean> =>
  (await run('UPDATE telebey_admin_passes SET ended_at = ?, why = ? WHERE id = ? AND ended_at IS NULL', [iso(), why, id])).rowsAffected === 1;

// ─── Tickets: what a question and its answer have in common ─────────────────

async function makeTicket(who: App.Staff, what: string, data: Record<string, string>): Promise<string> {
  const id = randomBytes(24).toString('base64url');
  await run('DELETE FROM telebey_admin_tickets WHERE ends_at < ?', [iso()]);
  await run('INSERT INTO telebey_admin_tickets (id, admin_id, what, data, ends_at) VALUES (?, ?, ?, ?, ?)', [
    id, who.id, what, seal('admin tickets', JSON.stringify(data), id), iso(Date.now() + TICKET_FOR)
  ]);
  return id;
}
/** Works once. */
async function useTicket(who: App.Staff, what: string, id: string): Promise<Record<string, string>> {
  const row = (await run('DELETE FROM telebey_admin_tickets WHERE id = ? AND admin_id = ? AND what = ? AND ends_at > ? RETURNING data', [id, who.id, what, iso()])).rows[0];
  if (!row) throw new DoorError('That took too long. Start again.');
  return JSON.parse(unseal('admin tickets', String(row.data), id)) as Record<string, string>;
}

// ─── Coming in ──────────────────────────────────────────────────────────────

const factorsOf = async (adminId: string, kind?: Kind) =>
  (await run(`SELECT * FROM telebey_admin_factors WHERE admin_id = ?${kind ? ' AND kind = ?' : ''} ORDER BY created_at`, kind ? [adminId, kind] : [adminId])).rows;
/** Whether an administrator can make setup codes. */
const anybody = async (): Promise<boolean> =>
  (await run('SELECT 1 FROM telebey_admin_factors f JOIN telebey_admin_people p ON p.id = f.admin_id WHERE p.admin = 1 LIMIT 1')).rows.length > 0;

/** Every member of Arabic Diraco has a password, so only who belongs in Admin gets a line here: administrators, and who had a setup code. */
async function meet(who: App.Staff, invited = false): Promise<void> {
  const line = [who.id, who.name, who.role, who.admin ? 1 : 0, iso()];
  if (who.admin || invited) {
    await run('INSERT INTO telebey_admin_people (id, name, role, admin, seen_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET name = ?2, role = ?3, admin = ?4, seen_at = ?5', line);
  } else {
    await run('UPDATE telebey_admin_people SET name = ?2, role = ?3, admin = ?4, seen_at = ?5 WHERE id = ?1', line);
  }
}

/** Counts a try before it is looked at, so trying many at once doesn't help. A passkey can't be guessed, so that always stays open. */
async function countTry(who: App.Staff, from: From): Promise<void> {
  const hourAgo = iso(Date.now() - HOUR);
  const row = (await run(
    `UPDATE telebey_admin_people SET wrong = CASE WHEN wrong_since < ?2 THEN 1 ELSE wrong + 1 END, wrong_since = CASE WHEN wrong_since < ?2 THEN ?3 ELSE wrong_since END
      WHERE id = ?1 RETURNING wrong`,
    [who.id, hourAgo, iso()]
  )).rows[0];
  if (!row && tooManyBy(who.id, 'setup codes', MOST_WRONG)) throw new DoorError('Too many wrong codes. Try again in an hour.', 429);
  const wrong = Number(row?.wrong ?? 1);
  if (wrong === MOST_WRONG + 1) void note('admin.code-guess', { who: who.name, address: from.address });
  if (wrong > MOST_WRONG) throw new DoorError('Too many wrong codes. Use a passkey, or try again in an hour.', 429);
}
async function wrong(who: App.Staff, from: From, what: string): Promise<never> {
  void note('admin.wrong-code', { who: who.name, address: from.address, details: { what } });
  throw new DoorError('That isn’t the right code.');
}

export async function doorState(who: App.Staff, pass: string | null, from: From) {
  await meet(who);
  const [factors, recovery, state, some] = await Promise.all([
    factorsOf(who.id), run('SELECT COUNT(*) AS n FROM telebey_admin_recovery WHERE admin_id = ?', [who.id]), checkPass(who, pass, from), anybody()
  ]);
  return {
    who,
    state,
    enrolled: factors.length > 0,
    /** Nobody has a second step yet, so the setup code is in the log of the server. */
    first: !some,
    has: { passkey: factors.some((f) => f.kind === 'passkey'), app: factors.some((f) => f.kind === 'app'), recovery: Number(recovery.rows[0].n) },
    canPasskey: adminOrigin() !== null,
    // Only for somebody who is in. Before that, how somebody protects themselves is nobody's business.
    factors: state === 'outside' ? [] : factors.map((f) => ({ id: String(f.id), kind: String(f.kind) as Kind, name: String(f.name), createdAt: String(f.created_at), usedAt: f.used_at ? String(f.used_at) : null }))
  };
}

export async function askPasskey(who: App.Staff) {
  const origin = adminOrigin();
  const keys = await factorsOf(who.id, 'passkey');
  if (!origin || !keys.length) throw new DoorError('You have no passkey here.');
  const options = await generateAuthenticationOptions({
    rpID: origin.hostname,
    userVerification: 'required',
    allowCredentials: keys.map((k) => ({ id: String(k.id), transports: String(k.transports).split(',').filter(Boolean) as WebAuthnCredential['transports'] }))
  });
  return { options, ticket: await makeTicket(who, 'passkey', { challenge: options.challenge }) };
}

export async function enterWithPasskey(who: App.Staff, ticket: string, answer: AuthenticationResponseJSON, from: From): Promise<string> {
  const { challenge } = await useTicket(who, 'passkey', ticket);
  const key = (await factorsOf(who.id, 'passkey')).find((k) => k.id === answer?.id);
  const origin = adminOrigin();
  if (!key || !origin) throw new DoorError('We don’t know that passkey.');
  const checked = await verifyAuthenticationResponse({
    response: answer, expectedChallenge: challenge, expectedOrigin: origin.origin, expectedRPID: origin.hostname, requireUserVerification: true,
    credential: { id: String(key.id), publicKey: new Uint8Array(Buffer.from(String(key.public_key), 'base64url')), counter: Number(key.counter) }
  }).catch((err: Error) => {
    console.warn('[admin] passkey refused:', err.message);
    return null;
  });
  if (!checked?.verified) {
    void note('admin.wrong-code', { who: who.name, address: from.address, details: { what: 'passkey' } });
    throw new DoorError('That passkey didn’t work. Try again.');
  }
  await run('UPDATE telebey_admin_factors SET counter = ?, used_at = ? WHERE id = ?', [checked.authenticationInfo.newCounter, iso(), String(key.id)]);
  return givePass(who, 'passkey', from);
}

export async function enterWithNumbers(who: App.Staff, given: string, from: From): Promise<string> {
  const code = given.replace(/\D/g, '');
  const apps = await factorsOf(who.id, 'app');
  if (!apps.length) throw new DoorError('You have no code app here.');
  await countTry(who, from);
  for (const app of code.length === 6 ? apps : []) {
    const step = stepOf(Buffer.from(unseal('admin code apps', String(app.secret), String(app.id)), 'base64url'), code);
    if (!step) continue;
    // Every code works once, so somebody who looked over a shoulder comes too late.
    const first = await run('UPDATE telebey_admin_factors SET last_step = ?1, used_at = ?2 WHERE id = ?3 AND last_step < ?1', [step, iso(), String(app.id)]);
    if (first.rowsAffected) return givePass(who, 'code app', from);
  }
  return wrong(who, from, 'code app');
}

export async function enterWithRecovery(who: App.Staff, given: string, from: From): Promise<string> {
  await countTry(who, from);
  const used = await run('DELETE FROM telebey_admin_recovery WHERE code = ? AND admin_id = ?', [recoveryHash(who.id, given), who.id]);
  if (!used.rowsAffected) return wrong(who, from, 'recovery code');
  const left = Number((await run('SELECT COUNT(*) AS n FROM telebey_admin_recovery WHERE admin_id = ?', [who.id])).rows[0].n);
  void note('admin.recovery', { who: who.name, address: from.address, details: { left } });
  return givePass(who, 'recovery code', from);
}

// ─── Setting it up ──────────────────────────────────────────────────────────

const recoveryHash = (adminId: string, code: string): string => fingerprint('admin recovery codes', `${adminId} ${plain(code)}`);
const inviteHash = (code: string): string => fingerprint('admin setup codes', plain(code));

/** Whoever has a second step already takes that first. Whoever hasn't needs a setup code. Returns the code's place in the database. */
async function mayAdd(who: App.Staff, setup: string, pass: string | null, from: From): Promise<string> {
  if ((await factorsOf(who.id)).length) {
    if ((await checkPass(who, pass, from)) !== 'fresh') throw new DoorError('Do the second step first.', 401, 'CONFIRM');
    return '';
  }
  await countTry(who, from);
  const hash = inviteHash(setup);
  const good = (await run('SELECT made_by FROM telebey_admin_invites WHERE code = ? AND used_at IS NULL AND ends_at > ?', [hash, iso()])).rows[0];
  // The code from the server's log is only for the very first, and that has to be somebody who can make codes for the others.
  if (!good || (good.made_by === SERVER && (!who.admin || (await anybody())))) return wrong(who, from, 'setup code');
  await meet(who, true);
  await run('UPDATE telebey_admin_people SET wrong = 0 WHERE id = ?', [who.id]);
  return hash;
}

export async function startApp(who: App.Staff, setup: string, pass: string | null, from: From) {
  const invite = await mayAdd(who, setup, pass, from);
  const secret = randomBytes(20);
  const words = base32(secret);
  const uri = `otpauth://totp/${encodeURIComponent(`Telebey Admin:${who.name}`)}?secret=${words}&issuer=${encodeURIComponent('Telebey Admin')}`;
  return { ticket: await makeTicket(who, 'app', { secret: secret.toString('base64url'), invite }), secret: words.replace(/(.{4})(?=.)/g, '$1 '), uri, qrSvg: renderSVG(uri) };
}

export async function finishApp(who: App.Staff, ticket: string, given: string, name: string, from: From) {
  // A typing mistake must not mean starting over, so the ticket stays until the code is right.
  const row = (await run("SELECT data FROM telebey_admin_tickets WHERE id = ? AND admin_id = ? AND what = 'app' AND ends_at > ?", [ticket, who.id, iso()])).rows[0];
  if (!row) throw new DoorError('That took too long. Start again.');
  await countTry(who, from);
  const { secret, invite } = JSON.parse(unseal('admin tickets', String(row.data), ticket)) as { secret: string; invite: string };
  const step = stepOf(Buffer.from(secret, 'base64url'), given.replace(/\D/g, ''));
  if (!step) return wrong(who, from, 'code app');
  await useTicket(who, 'app', ticket);
  const id = randomBytes(12).toString('base64url');
  return addFactor(who, invite, from, {
    sql: 'INSERT INTO telebey_admin_factors (id, admin_id, kind, name, secret, last_step, created_at, used_at) VALUES (?1, ?2, \'app\', ?3, ?4, ?5, ?6, ?6)',
    args: [id, who.id, name.trim().slice(0, 60) || 'Code app', seal('admin code apps', secret, id), step, iso()]
  }, 'code app');
}

export async function startPasskey(who: App.Staff, setup: string, pass: string | null, from: From) {
  const origin = adminOrigin();
  if (!origin) throw new DoorError('Set ADMIN_ORIGIN on the server first. A passkey belongs to one address.');
  const invite = await mayAdd(who, setup, pass, from);
  const options = await generateRegistrationOptions({
    rpName: 'Telebey Admin',
    rpID: origin.hostname,
    userName: who.name,
    userID: new Uint8Array(createHash('sha256').update(`telebey admin ${who.id}`).digest()),
    attestationType: 'none',
    excludeCredentials: (await factorsOf(who.id, 'passkey')).map((k) => ({ id: String(k.id) })),
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' }
  });
  return { options, ticket: await makeTicket(who, 'new passkey', { challenge: options.challenge, invite }) };
}

export async function finishPasskey(who: App.Staff, ticket: string, answer: RegistrationResponseJSON, name: string, from: From) {
  const { challenge, invite } = await useTicket(who, 'new passkey', ticket);
  const origin = adminOrigin();
  const checked = await verifyRegistrationResponse({
    response: answer, expectedChallenge: challenge, expectedOrigin: origin?.origin ?? '', expectedRPID: origin?.hostname ?? '', requireUserVerification: true
  }).catch((err: Error) => {
    console.warn('[admin] passkey refused:', err.message);
    return null;
  });
  if (!checked?.verified || !checked.registrationInfo) throw new DoorError('That passkey didn’t work. Try again.');
  const { credential } = checked.registrationInfo;
  return addFactor(who, invite, from, {
    sql: "INSERT INTO telebey_admin_factors (id, admin_id, kind, name, public_key, transports, counter, created_at, used_at) VALUES (?1, ?2, 'passkey', ?3, ?4, ?5, ?6, ?7, ?7)",
    args: [credential.id, who.id, name.trim().slice(0, 60) || 'Passkey', Buffer.from(credential.publicKey).toString('base64url'), (credential.transports ?? []).join(','), credential.counter, iso()]
  }, 'passkey');
}

/** The first one comes with recovery codes and a pass. */
async function addFactor(who: App.Staff, invite: string, from: From, insert: InStatement, how: string): Promise<{ pass?: string; recovery?: string[] }> {
  if (invite) {
    const used = await run('UPDATE telebey_admin_invites SET used_by = ?, used_at = ? WHERE code = ? AND used_at IS NULL AND ends_at > ?2', [who.name, iso(), invite]);
    if (!used.rowsAffected) throw new DoorError('Somebody else used that setup code. Ask for a new one.');
  }
  await (await db()).execute(insert);
  void note('admin.factor-added', { who: who.name, address: from.address, details: { how, device: deviceLabel(deviceName(from.agent)) } });
  return invite ? { pass: await givePass(who, how, from), recovery: await newRecovery(who) } : {};
}

/** The old ones stop working. */
export async function newRecovery(who: App.Staff): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODES }, () => typed(12));
  await (await db()).batch(
    [
      { sql: 'DELETE FROM telebey_admin_recovery WHERE admin_id = ?', args: [who.id] },
      ...codes.map((c) => ({ sql: 'INSERT INTO telebey_admin_recovery (code, admin_id) VALUES (?, ?)', args: [recoveryHash(who.id, c), who.id] }))
    ],
    'write'
  );
  return codes;
}

export async function removeFactor(who: App.Staff, id: string, from: From): Promise<void> {
  const res = await run('DELETE FROM telebey_admin_factors WHERE id = ?1 AND admin_id = ?2 AND (SELECT COUNT(*) FROM telebey_admin_factors WHERE admin_id = ?2) > 1', [id, who.id]);
  if (!res.rowsAffected) throw new DoorError('Add another one first. Without a second step you can’t come in.');
  void note('admin.factor-removed', { who: who.name, address: from.address });
}

export async function leave(who: App.Staff, pass: string | null, from: From): Promise<void> {
  const [, id, secret] = PASS.exec(pass ?? '') ?? [];
  if (!id) return;
  const p = (await run('SELECT secret FROM telebey_admin_passes WHERE id = ? AND admin_id = ?', [id, who.id])).rows[0];
  if (p && same(String(p.secret), passHash(id, secret)) && (await endPass(id, 'signed-out'))) void note('admin.left', { who: who.name, address: from.address });
}

// ─── The others ─────────────────────────────────────────────────────────────

const SERVER = 'the server';
const publicId = (id: string): string => createHash('sha256').update(id).digest('base64url').slice(0, 16);

export async function listPeople(pass: string | null) {
  const here = PASS.exec(pass ?? '')?.[1] ?? '';
  const [people, factors, passes, invites, recovery] = await Promise.all([
    run('SELECT * FROM telebey_admin_people ORDER BY seen_at DESC'),
    run('SELECT admin_id, kind FROM telebey_admin_factors'),
    run('SELECT * FROM telebey_admin_passes WHERE ended_at IS NULL AND seen_at > ? AND created_at > ? ORDER BY seen_at DESC', [iso(Date.now() - UNUSED_FOR), iso(Date.now() - LONGEST)]),
    run('SELECT * FROM telebey_admin_invites WHERE used_at IS NULL AND ends_at > ? AND made_by != ?', [iso(), SERVER]),
    run('SELECT admin_id, COUNT(*) AS n FROM telebey_admin_recovery GROUP BY admin_id')
  ]);
  return {
    people: people.rows.map((p) => ({
      id: String(p.id),
      name: String(p.name),
      role: String(p.role),
      admin: p.admin === 1,
      seenAt: String(p.seen_at),
      passkeys: factors.rows.filter((f) => f.admin_id === p.id && f.kind === 'passkey').length,
      apps: factors.rows.filter((f) => f.admin_id === p.id && f.kind === 'app').length,
      recovery: Number(recovery.rows.find((r) => r.admin_id === p.id)?.n ?? 0),
      inside: passes.rows.filter((x) => x.admin_id === p.id).map((x) => ({
        id: publicId(String(x.id)), device: String(x.device), address: String(x.address), since: String(x.created_at), seenAt: String(x.seen_at), here: x.id === here
      }))
    })),
    invites: invites.rows.map((i) => ({ madeBy: String(i.made_by), madeAt: String(i.made_at), endsAt: String(i.ends_at) }))
  };
}

/** A setup code for a colleague, or for one who lost everything. It works once, for a day. */
export async function invite(who: App.Staff, from: From): Promise<{ code: string; endsAt: string }> {
  const code = typed(12);
  const endsAt = iso(Date.now() + INVITE_FOR);
  await run('INSERT INTO telebey_admin_invites (code, made_by, made_at, ends_at) VALUES (?, ?, ?, ?)', [inviteHash(code), who.name, iso(), endsAt]);
  void note('admin.invited', { who: who.name, address: from.address });
  return { code, endsAt };
}

export async function endOthers(who: App.Staff, adminId: string, id: string, from: From): Promise<number> {
  let n = 0;
  for (const p of (await run('SELECT id FROM telebey_admin_passes WHERE admin_id = ? AND ended_at IS NULL', [adminId])).rows) {
    if ((!id || publicId(String(p.id)) === id) && (await endPass(String(p.id), 'ended'))) n++;
  }
  if (n) void note('admin.ended', { who: who.name, address: from.address, target: adminId, details: { passes: n } });
  return n;
}

/** After an alarm. The log knows administrators by name. */
export async function endEveryPass(name: string): Promise<number> {
  return (await run("UPDATE telebey_admin_passes SET ended_at = ?, why = 'alarm' WHERE ended_at IS NULL AND admin_id IN (SELECT id FROM telebey_admin_people WHERE name = ?)", [iso(), name])).rowsAffected;
}

/** For somebody who lost their phone, or who left. Then they need a setup code to come in again. */
export async function resetPerson(by: string, adminId: string, address: string): Promise<boolean> {
  const name = (await run('SELECT name FROM telebey_admin_people WHERE id = ?', [adminId])).rows[0]?.name;
  if (name === undefined) return false;
  await (await db()).batch(
    [
      { sql: 'DELETE FROM telebey_admin_factors WHERE admin_id = ?', args: [adminId] },
      { sql: 'DELETE FROM telebey_admin_recovery WHERE admin_id = ?', args: [adminId] },
      { sql: 'DELETE FROM telebey_admin_tickets WHERE admin_id = ?', args: [adminId] },
      { sql: "UPDATE telebey_admin_passes SET ended_at = ?, why = 'reset' WHERE admin_id = ? AND ended_at IS NULL", args: [iso(), adminId] },
      { sql: 'UPDATE telebey_admin_people SET wrong = 0 WHERE id = ?', args: [adminId] }
    ],
    'write'
  );
  void note('admin.reset', { who: by, address, target: String(name) });
  return true;
}

/** How many administrators have a second step. For the checks before going live. */
export const countProtected = async (): Promise<number> => Number((await run('SELECT COUNT(DISTINCT f.admin_id) AS n FROM telebey_admin_factors f JOIN telebey_admin_people p ON p.id = f.admin_id WHERE p.admin = 1')).rows[0].n);

/** At the start: a setup code for the very first administrator, and somebody who has to start over. */
export async function openDoor(): Promise<void> {
  const reset = setting('ADMIN_RESET');
  const done = (await run("SELECT value FROM telebey_meta WHERE key = 'admin_reset'")).rows[0]?.value;
  if (reset && reset !== done) {
    const name = reset.replace(/#\d*$/, '').trim().toLowerCase();
    const found = (await run('SELECT id FROM telebey_admin_people WHERE lower(name) = ?1 OR lower(id) = ?1', [name])).rows;
    for (const p of found) await resetPerson(SERVER, String(p.id), '');
    await run("INSERT INTO telebey_meta (key, value) VALUES ('admin_reset', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [reset]);
    console.warn(found.length ? `[admin] The second step of ${name} is gone. Take ADMIN_RESET out of the settings again.` : `[admin] ADMIN_RESET: nobody here is called ${name}.`);
    if (found.length && (await anybody())) {
      const { code } = await invite({ id: SERVER, name: 'ADMIN_RESET', role: '', admin: true }, { address: '', agent: '' });
      console.warn(`[admin] Setup code for ${name}, for one day: ${code}`);
    }
  }
  await run('DELETE FROM telebey_admin_invites WHERE made_by = ? OR ends_at < ?', [SERVER, iso(Date.now() - 30 * 24 * HOUR)]);
  if (await anybody()) return;
  const own = setting('ADMIN_SETUP_CODE');
  if (own && plain(own).length < 12) console.error('[admin] ADMIN_SETUP_CODE is too short. It takes at least 12 letters and numbers.');
  const code = plain(own).length >= 12 ? own : typed(12);
  await run('INSERT INTO telebey_admin_invites (code, made_by, made_at, ends_at) VALUES (?, ?, ?, ?)', [inviteHash(code), SERVER, iso(), iso(Date.now() + 365 * 24 * HOUR)]);
  if (code !== own) console.warn(`[admin] Nobody has a second step for Admin yet. Setup code for the first administrator: ${code}`);
}

/** Ended ones stay for a while, because they say where somebody got in. */
export async function dropOldPasses(): Promise<void> {
  await run('DELETE FROM telebey_admin_passes WHERE seen_at < ?', [iso(Date.now() - 180 * 24 * HOUR)]);
  await run('DELETE FROM telebey_admin_tickets WHERE ends_at < ?', [iso()]);
}
