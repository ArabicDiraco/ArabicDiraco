import { createHash } from 'node:crypto';
import { deleteCookie, getCookie, getHeader, setCookie, type H3Event } from 'h3';
import type { AdminSession, AdminUser, Door } from '../../shared/types/session';

/**
 * Who is signed in to Admin. The keys stay on this server's side: they live in cookies that no script on a page can read, and only
 * this server sends them on. Two are needed: the key from Arabic Diraco, for the password, and the pass from the Telebey site, for
 * the second step. Without both nothing in Admin answers.
 */

const KEY = 'diraco_admin';
const RENEW = 'diraco_admin_renew';
const PASS = 'telebey_pass';
export const MARK = 'diraco_admin_browser';

const DAY = 24 * 60 * 60;
const secure = (event: H3Event): boolean => originOf(event).startsWith('https://');
/** Browsers only take __Host- from this very address over https, so no other site of ours can slip one in. */
export const cookieName = (event: H3Event, name: string): string => (secure(event) ? `__Host-${name}` : name);
/** Without `seconds` it goes when the browser closes. */
function keep(event: H3Event, name: string, value: string, seconds = 0): void {
  setCookie(event, cookieName(event, name), value, { path: '/', httpOnly: true, sameSite: 'strict', secure: secure(event), ...(seconds > 0 ? { maxAge: seconds } : {}) });
}
const drop = (event: H3Event, name: string): void => deleteCookie(event, cookieName(event, name), { path: '/', httpOnly: true, sameSite: 'strict', secure: secure(event) });
const hash = (text: string): string => createHash('sha256').update(text).digest('base64url');

// ─── The key from Arabic Diraco ─────────────────────────────────────────────

interface Keys { access: string; renew: string }
const SIGN_IN = () => new Refusal(401, 'Sign in to Admin first.', 'SIGN_IN');
const NO_API = () => new Refusal(503, 'The sign-in service doesn’t answer right now. Try again in a moment.');

async function askAuth(path: string, body: unknown, token = ''): Promise<Response> {
  const res = await fetch(`${apiBase()}/api/v1/auth/${path}`, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(15_000)
  }).catch(() => null);
  if (!res || res.status >= 500) throw NO_API();
  return res;
}
async function keysFrom(res: Response): Promise<Keys | null> {
  const body = (await res.json().catch(() => null)) as { accessToken?: unknown; refreshToken?: unknown } | null;
  const good = (v: unknown): v is string => typeof v === 'string' && /^[\w.~+/=-]{1,3500}$/.test(v);
  return good(body?.accessToken) ? { access: body.accessToken, renew: good(body.refreshToken) ? body.refreshToken : '' } : null;
}

/** `until` is when it stops for good, in milliseconds. Zero: when the browser closes. */
function saveKeys(event: H3Event, keys: Keys, until: number): void {
  const seconds = until ? Math.max(1, Math.round((until - Date.now()) / 1000)) : 0;
  keep(event, KEY, keys.access, seconds);
  if (keys.renew) keep(event, RENEW, `${until}.${keys.renew}`, seconds);
  event.context.adminKey = keys.access;
}
function dropKeys(event: H3Event): void {
  for (const name of [KEY, RENEW, PASS]) drop(event, name);
  event.context.adminKey = event.context.adminPass = '';
}

/** Keys run out quickly. When a page asks ten things at once, only one of them gets new keys and the others share those. */
const renewing = new Map<string, { until: number; keys: Promise<Keys | null> }>();
async function renewKeys(event: H3Event): Promise<string> {
  const [, until = '0', old = ''] = /^(\d{1,15})\.(.+)$/.exec(getCookie(event, cookieName(event, RENEW)) ?? '') ?? [];
  if (!old) return '';
  const now = Date.now();
  for (const [k, v] of renewing) if (v.until < now) renewing.delete(k);
  const id = hash(old);
  let found = renewing.get(id);
  if (!found) {
    found = { until: now + 60_000, keys: askAuth('refresh', { refreshToken: old }).then((res) => (res.ok ? keysFrom(res) : null)) };
    renewing.set(id, found);
    // No answer isn't a no.
    found.keys.catch(() => renewing.delete(id));
  }
  const keys = await found.keys;
  if (!keys) return '';
  saveKeys(event, keys, Number(until));
  return keys.access;
}

/** Whether it runs out within half a minute. The API decides if it still counts; this only saves asking twice. */
function endsSoon(key: string): boolean {
  try {
    const { exp } = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()) as { exp?: number };
    return typeof exp === 'number' && exp * 1000 < Date.now() + 30_000;
  } catch {
    return false;
  }
}
async function needKey(event: H3Event): Promise<string> {
  const held = (event.context.adminKey as string | undefined) ?? getCookie(event, cookieName(event, KEY)) ?? '';
  if (held && !endsSoon(held)) return held;
  const key = (await renewKeys(event)) || held;
  if (!key) throw SIGN_IN();
  return key;
}
/** Asks something with the key, and once more with a new one when the old one ran out. */
export async function withKey(event: H3Event, ask: (key: string) => Promise<Response>, again = true): Promise<Response> {
  const key = await needKey(event);
  const res = await ask(key);
  if (res.status !== 401 || !again || (await codeOf(res))) return res;
  const fresh = await renewKeys(event);
  return fresh && fresh !== key ? ask(fresh) : res;
}
const codeOf = async (res: Response): Promise<string> => String(((await res.clone().json().catch(() => null)) as { code?: unknown } | null)?.code ?? '');

// ─── The pass from the Telebey site ─────────────────────────────────────────

export const passOf = (event: H3Event): string => (event.context.adminPass as string | undefined) ?? getCookie(event, cookieName(event, PASS)) ?? '';

/** What was good a moment ago still is, so one page doesn't ask the same ten times. */
const KNOWN_FOR = 10_000;
const known = new Map<string, { until: number; who: Door['who'] }>();
const knownAs = (event: H3Event, key: string): string => hash([key, passOf(event), getHeader(event, 'user-agent') ?? ''].join('\n'));

async function askDoor(event: H3Event): Promise<Door> {
  const res = await withKey(event, (token) => askTelebey(event, '/api/telebey/admin/door', { token, pass: passOf(event), wait: 10_000 }));
  if (res.ok) return (await res.json()) as Door;
  if (res.status === 401) throw SIGN_IN();
  const said = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
  throw new Refusal(res.status === 403 ? 403 : 503, said || 'The second step can’t be checked right now. Try again in a moment.');
}

/** Everything in Admin starts here: signed in, and past the second step. When the Telebey site doesn't answer, nobody gets in. */
export async function needInside(event: H3Event): Promise<Door['who']> {
  const now = Date.now();
  const found = known.get(knownAs(event, await needKey(event)));
  if (found && found.until > now) return found.who;
  const door = await askDoor(event);
  if (door.state === 'outside') throw new Refusal(401, 'Do the second step first.', 'SECOND_STEP');
  for (const [k, v] of known) if (v.until < now) known.delete(k);
  known.set(knownAs(event, await needKey(event)), { until: now + KNOWN_FOR, who: door.who });
  return door.who;
}
export async function needAdmin(event: H3Event): Promise<Door['who']> {
  const who = await needInside(event);
  if (!who.admin) throw new Refusal(403, 'Only administrators can do this.');
  return who;
}
/** For what can do real harm: an administrator whose second step is from the last ten minutes. */
export async function needFresh(event: H3Event): Promise<Door['who']> {
  const who = await needAdmin(event);
  if ((await askDoor(event)).state !== 'fresh') throw new Refusal(401, 'Do the second step again for this.', 'CONFIRM');
  return who;
}

/** One action at the door. A pass that comes back goes into the cookie, never to the page. */
export async function useDoor(event: H3Event, action: Record<string, unknown>): Promise<Record<string, unknown>> {
  known.delete(knownAs(event, await needKey(event)));
  const res = await withKey(event, (token) => askTelebey(event, '/api/telebey/admin/door', { method: 'POST', token, pass: passOf(event), body: jsonBody(action) }));
  const { pass, ...rest } = ((await res.json().catch(() => null)) ?? { error: 'That didn’t work. Try again.' }) as Record<string, unknown>;
  if (!res.ok) throw new Refusal(res.status, String(rest.error ?? 'That didn’t work. Try again.'), String(rest.code ?? ''));
  if (typeof pass === 'string' && pass) {
    // Longer than the Telebey site lets it count, which is twelve hours.
    keep(event, PASS, pass, getCookie(event, cookieName(event, RENEW))?.startsWith('0.') === false ? DAY / 2 : 0);
    event.context.adminPass = pass;
  }
  return rest;
}

// ─── Coming and going ───────────────────────────────────────────────────────

const ROLES = ['User', 'Creator', 'Journalist', 'Editor', 'Moderator', 'Admin', 'SuperAdmin'];
/** The API sends a role as a number or as a word. */
const roleName = (role: unknown): string => (/^\d+$/.test(String(role)) ? (ROLES[Number(role)] ?? String(role)) : String(role || 'User'));

/** Null: not signed in. */
export async function sessionOf(event: H3Event): Promise<AdminSession> {
  const nobody = { user: null, door: null };
  if (!getCookie(event, cookieName(event, KEY)) && !getCookie(event, cookieName(event, RENEW)) && !event.context.adminKey) return nobody;
  try {
    const res = await withKey(event, (key) =>
      fetch(`${apiBase()}/api/v1/users/me`, { headers: { accept: 'application/json', authorization: `Bearer ${key}` }, redirect: 'error', signal: AbortSignal.timeout(10_000) }).catch(() => { throw NO_API(); })
    );
    if (res.status >= 500) throw NO_API();
    if (!res.ok) throw SIGN_IN();
    const p = (await res.json()) as Record<string, unknown>;
    const user: AdminUser = {
      id: String(p.id), email: String(p.email ?? ''), username: String(p.username ?? ''), displayName: String(p.displayName || p.username || p.email || ''),
      role: roleName(p.role), avatarUrl: typeof p.avatarUrl === 'string' ? p.avatarUrl : undefined
    };
    return { user, door: await askDoor(event) };
  } catch (err) {
    if (!(err instanceof Refusal) || err.code !== 'SIGN_IN') throw err;
    dropKeys(event);
    return nobody;
  }
}

export async function signIn(event: H3Event, account: string, password: string, stay: boolean): Promise<void> {
  const go = startTry(event, account);
  if (go.closed) throw new Refusal(429, 'Too many tries. Wait a quarter of an hour, or use a browser where you signed in before.');
  const res = await askAuth('login', { emailOrUsername: account, email: account, password }).catch((err) => {
    go.right();
    throw err;
  });
  const keys = res.ok ? await keysFrom(res) : null;
  if (!keys) {
    if (res.status === 429) throw new Refusal(429, 'Too many tries. Wait a moment.');
    const tell = (what: string) => linkSecret() ? askTelebey(event, '/api/telebey/admin/report', { method: 'POST', body: jsonBody({ what, account }) }).catch(() => {}) : null;
    void tell('wrong');
    if (go.last) void tell('closed');
    throw new Refusal(400, 'That name and password don’t go together.');
  }
  go.right();
  // Somebody else's pass on this browser is of no use here.
  drop(event, PASS);
  event.context.adminPass = '';
  saveKeys(event, keys, stay ? Date.now() + 7 * DAY * 1000 : 0);
  keep(event, MARK, makeMark(account), 180 * DAY);
}

/** Ends it at both places, so a copy of the cookies is worth nothing afterwards. */
export async function signOut(event: H3Event): Promise<void> {
  const key = getCookie(event, cookieName(event, KEY)) ?? '';
  const renew = /^\d+\.(.+)$/.exec(getCookie(event, cookieName(event, RENEW)) ?? '')?.[1] ?? '';
  if (key) {
    known.delete(knownAs(event, key));
    const left = await askTelebey(event, '/api/telebey/admin/door', { method: 'POST', token: key, pass: passOf(event), body: jsonBody({ action: 'leave' }), wait: 8_000 }).catch(() => null);
    if (!left?.ok) console.warn('[admin] the pass could not be ended at the Telebey site. It stops by itself after half an hour.');
    if (renew) await askAuth('revoke-token', { refreshToken: renew }, key).catch(() => {});
    await askAuth('logout', {}, key).catch(() => {});
  }
  dropKeys(event);
}
