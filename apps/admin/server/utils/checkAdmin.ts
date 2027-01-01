const ADMIN_ROLES = new Set(['Admin', 'SuperAdmin', '5', '6']);
const ACTIVE = new Set(['Active', '0']);

export const ADMIN_PROBLEMS = {
  401: 'Sign in to Admin first.',
  403: 'Only administrators can do this.',
  503: 'The sign-in service cannot be reached right now.',
} as const;

/**
 * For routes that Admin answers itself: anyone can make a cookie, so the Arabic Diraco API is asked whose token it is.
 * 200 for an active administrator, otherwise the HTTP status to answer with. Without an answer the door stays closed.
 */
export async function checkAdmin(token: string | undefined): Promise<200 | 401 | 403 | 503> {
  if (!token || !/^[\w.~+/=-]{1,8192}$/.test(token)) return 401;

  const base = (
    process.env.INTERNAL_ARABICDIRACO_API_URL ||
    process.env.ARABICDIRACO_API_URL ||
    process.env.NUXT_ARABICDIRACO_INTERNAL_API_URL ||
    process.env.NUXT_PUBLIC_ARABICDIRACO_API_URL ||
    process.env.PUBLIC_ARABICDIRACO_API_URL ||
    'http://localhost:5000'
  ).replace(/\/+$/, '');

  try {
    const res = await fetch(`${base}/api/v1/auth/me`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    if ([401, 403, 404].includes(res.status)) return 401;
    if (!res.ok) return 503;
    const user = (await res.json()) as { role?: unknown; status?: unknown } | null;
    if (!user || !ADMIN_ROLES.has(String(user.role))) return 403;
    if (user.status !== undefined && !ACTIVE.has(String(user.status))) return 403;
    return 200;
  } catch {
    return 503;
  }
}
