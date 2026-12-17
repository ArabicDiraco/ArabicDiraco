import type { Cookies } from '@sveltejs/kit';
import { apiUrl, tokenExpiresAt } from './api';

export const ACCESS = 'bk_at';
export const REFRESH = 'bk_rt';
export const USER = 'bk_user';

interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresAtUtc: string;
  user: { id: string; email: string; displayName: string; username: string };
}

/** httpOnly + SameSite=Strict: the browser sends them only to this origin and scripts cannot read them. */
function cookieOptions(secure: boolean, maxAge: number) {
  return { path: '/', httpOnly: true, sameSite: 'strict' as const, secure, maxAge };
}

export function storeSession(cookies: Cookies, auth: AuthResponse, secure: boolean) {
  const accessAge = Math.max(60, Math.floor(((tokenExpiresAt(auth.accessToken) ?? Date.now() + 15 * 60_000) - Date.now()) / 1000));
  cookies.set(ACCESS, auth.accessToken, cookieOptions(secure, accessAge));
  cookies.set(REFRESH, auth.refreshToken, cookieOptions(secure, 60 * 60 * 24 * 7));
  cookies.set(
    USER,
    JSON.stringify({ id: auth.user.id, email: auth.user.email, name: auth.user.displayName || auth.user.username }),
    cookieOptions(secure, 60 * 60 * 24 * 7)
  );
}

export function clearSession(cookies: Cookies) {
  for (const name of [ACCESS, REFRESH, USER]) cookies.delete(name, { path: '/' });
}

export async function login(fetchImpl: typeof fetch, emailOrUsername: string, password: string): Promise<AuthResponse | null> {
  const res = await fetchImpl(`${apiUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ emailOrUsername, password }),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) return null;
  const body = await res.json();
  return (body?.data ?? body) as AuthResponse;
}

export async function refresh(fetchImpl: typeof fetch, refreshToken: string): Promise<AuthResponse | null> {
  try {
    const res = await fetchImpl(`${apiUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ refreshToken }),
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) return null;
    const body = await res.json();
    return (body?.data ?? body) as AuthResponse;
  } catch {
    return null;
  }
}

export async function revoke(fetchImpl: typeof fetch, refreshToken: string) {
  try {
    await fetchImpl(`${apiUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      signal: AbortSignal.timeout(5000)
    });
  } catch {
    /* the cookies are cleared either way */
  }
}

/** Only same-site relative paths, so a crafted ?next= cannot send someone to another site after signing in. */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}
