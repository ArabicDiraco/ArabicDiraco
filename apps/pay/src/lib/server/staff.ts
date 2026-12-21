import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { apiUrl, answer, BankError } from '$lib/server/bank';
import { secureCookies } from '$lib/server/centralAuth';

/**
 * Staff sign-in for DIRO operations (/admin). Separate from the payer's Pay session on purpose: the backend never gives a
 * Pay session staff rights (DiracoPayController refuses non-user accounts), so staff sign in to the backend itself with
 * their staff account. The backend's tokens live in an encrypted, HttpOnly cookie for at most 8 hours, never in the page.
 */
export const STAFF_COOKIE = 'diro_staff';
const MAX_HOURS = 8;
const TIMEOUT_MS = 10000;
const STAFF_ROLES = new Set(['Admin', 'SuperAdmin', 5, 6] as (string | number)[]);

interface StaffSession { accessToken: string; refreshToken: string; accessExpiresAt: number; until: number; email: string }

function key(): Buffer | null {
  const s = (process.env.SESSION_SECRET || '').trim();
  return s.length >= 32 ? createHash('sha256').update('diro-staff:' + s).digest() : null;
}

function seal(s: StaffSession): string {
  const k = key();
  if (!k) throw new BankError(503, 'Staff sign-in needs SESSION_SECRET on this server.');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([c.update(JSON.stringify(s), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

function unseal(v: string): StaffSession | null {
  const k = key();
  if (!k) return null;
  try {
    const raw = Buffer.from(v, 'base64url');
    const d = createDecipheriv('aes-256-gcm', k, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const s = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8')) as StaffSession;
    return s?.accessToken && s.until > Date.now() ? s : null;
  } catch {
    return null;
  }
}

function write(cookies: Cookies, s: StaffSession) {
  cookies.set(STAFF_COOKIE, seal(s), { path: '/admin', httpOnly: true, sameSite: 'strict', secure: secureCookies(), maxAge: Math.floor((s.until - Date.now()) / 1000) });
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl() + path, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new BankError(503, 'The DIRO backend can’t be reached right now.');
  }
  if (res.status === 401) throw new BankError(401, 'That email and password don’t match a staff account.');
  return answer<T>(res);
}

interface AuthAnswer { accessToken: string; refreshToken: string; expiresAtUtc: string; user: { email: string; role: string | number } }

export async function staffSignIn(cookies: Cookies, email: string, password: string): Promise<void> {
  const a = await post<AuthAnswer>('/api/v1/auth/login', { emailOrUsername: email, password });
  if (!STAFF_ROLES.has(a.user.role)) throw new BankError(403, 'This account isn’t a staff account.');
  write(cookies, { accessToken: a.accessToken, refreshToken: a.refreshToken, accessExpiresAt: Date.parse(a.expiresAtUtc) || Date.now() + 10 * 60_000, until: Date.now() + MAX_HOURS * 3600_000, email: a.user.email });
}

export function staffSignOut(cookies: Cookies) {
  cookies.delete(STAFF_COOKIE, { path: '/admin', secure: secureCookies() });
}

/** The signed-in staff member's access token (refreshed when it is about to run out), or null. */
export async function staffToken(cookies: Cookies): Promise<{ token: string; email: string } | null> {
  const v = cookies.get(STAFF_COOKIE);
  const s = v ? unseal(v) : null;
  if (!s) return null;
  if (s.accessExpiresAt - Date.now() < 60_000) {
    try {
      const a = await post<AuthAnswer>('/api/v1/auth/refresh', { refreshToken: s.refreshToken });
      Object.assign(s, { accessToken: a.accessToken, refreshToken: a.refreshToken, accessExpiresAt: Date.parse(a.expiresAtUtc) || Date.now() + 10 * 60_000 });
      write(cookies, s);
    } catch {
      staffSignOut(cookies);
      return null;
    }
  }
  return { token: s.accessToken, email: s.email };
}

/** A call to /api/v1/diro with the staff member's token. */
export async function staffCall<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl() + '/api/v1/diro' + path, {
      ...init,
      headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch {
    throw new BankError(503, 'The DIRO backend can’t be reached right now.');
  }
  return answer<T>(res);
}
