import { createError, getCookie, type H3Event } from 'h3';

const ADMIN_ROLES = new Set(['Admin', 'SuperAdmin', '5', '6']);

/**
 * The administrator's access token, checked with the Arabic Diraco API. Needed wherever Admin does something itself
 * instead of passing the request on: a cookie alone proves nothing, because anyone can send one.
 */
export async function requireAdmin(event: H3Event): Promise<string> {
  const token = getCookie(event, 'arabicdiraco_admin_token');
  if (!token) throw createError({ statusCode: 401, data: { error: 'Sign in to Admin first.' } });
  const base = String(useRuntimeConfig(event).arabicDiracoInternalApiUrl).replace(/\/+$/, '');
  let res: Response;
  try {
    res = await fetch(`${base}/api/v1/auth/me`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw createError({ statusCode: 503, data: { error: 'The sign-in service cannot be reached right now.' } });
  }
  if (!res.ok) throw createError({ statusCode: res.status < 500 ? 401 : 503, data: { error: 'Sign in to Admin again.' } });
  const user = (await res.json().catch(() => null)) as { role?: unknown } | null;
  if (!ADMIN_ROLES.has(String(user?.role))) throw createError({ statusCode: 403, data: { error: 'Only administrators can do this.' } });
  return token;
}
