import { createHash } from 'node:crypto';
import { diracoApiUrl } from './cms';

const ADMIN_ROLES = new Set(['Admin', 'SuperAdmin', '5', '6']);
const ACTIVE = new Set(['Active', '0']);
const KEEP_MS = 60_000;
const known = new Map<string, number>();

export const ADMIN_PROBLEMS = {
  401: 'Sign in to Admin first.',
  403: 'Only administrators can do this.',
  503: 'The sign-in service cannot be reached right now.'
} as const;

/** Verifies a Diraco Admin Bearer token against /api/v1/auth/me (cached 60s). */
export async function checkAdmin(authorization: string | null): Promise<200 | 401 | 403 | 503> {
  const token = /^Bearer ([\w.~+/=-]{1,8192})$/i.exec(authorization ?? '')?.[1];
  if (!token) return 401;

  const id = createHash('sha256').update(token).digest('base64');
  const now = Date.now();
  if ((known.get(id) ?? 0) > now) return 200;
  for (const [key, until] of known) if (until <= now) known.delete(key);

  let res: Response;
  try {
    res = await fetch(`${diracoApiUrl()}/api/v1/auth/me`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8_000)
    });
  } catch {
    return 503;
  }

  if (res.status === 401 || res.status === 403 || res.status === 404) return 401;
  if (!res.ok) return 503;

  const user = (await res.json().catch(() => null)) as { role?: unknown; status?: unknown } | null;
  if (!user || !ADMIN_ROLES.has(String(user.role))) return 403;
  if (user.status !== undefined && !ACTIVE.has(String(user.status))) return 403;

  known.set(id, now + KEEP_MS);
  return 200;
}

export async function requireAdmin(request: Request): Promise<Response | null> {
  const status = await checkAdmin(request.headers.get('authorization'));
  if (status === 200) return null;
  return new Response(JSON.stringify({ error: ADMIN_PROBLEMS[status] }), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}
