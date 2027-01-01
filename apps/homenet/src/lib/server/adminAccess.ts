import { createHash } from 'node:crypto';
import { diracoApiUrl } from './cms';

/**
 * Who may use the admin part of the HomeNet API.
 *
 * Admin sends the access token of the signed-in administrator. HomeNet asks the Arabic Diraco API whose it is on
 * the first request and once a minute after that, so there is no separate password to keep.
 */

/** Everything else under /api/homenet needs an administrator, so a new route is closed until it is added here. */
const PUBLIC: Record<string, string[]> = {
  '/api/homenet/properties': ['GET'],
  '/api/homenet/properties/[id]': ['GET'],
  '/api/homenet/agents': ['GET'],
  '/api/homenet/app': ['GET'],
  '/api/homenet/news': ['GET'],
  '/api/homenet/news/[id]': ['GET'],
  '/api/homenet/suggest': ['GET'],
  '/api/homenet/leads': ['POST'],
  // These check the member's own sign-in.
  '/api/homenet/app/me': ['GET', 'POST', 'DELETE'],
  '/api/homenet/app/me/listings/[id]': ['POST', 'DELETE'],
  '/api/homenet/app/me/listings/[id]/permit': ['POST'],
  '/api/homenet/app/me/chats': ['POST'],
  '/api/homenet/app/me/chats/[id]': ['GET', 'POST'],
  '/api/homenet/app/me/blocks': ['POST'],
  '/api/homenet/app/me/style': ['POST'],
  '/api/homenet/app/submit': ['POST'],
  // Visitors without an account can report a home too.
  '/api/homenet/report': ['POST'],
  '/api/homenet/app/report': ['POST'],
  '/api/homenet/favorites': ['GET', 'POST'],
  '/api/homenet/saved-searches': ['GET', 'POST', 'DELETE']
};

export function needsAdmin(routeId: string | null, method: string, query: URLSearchParams): boolean {
  if (!routeId?.startsWith('/api/homenet')) return false;
  const verb = method === 'HEAD' ? 'GET' : method;
  if (!PUBLIC[routeId]?.includes(verb)) return true;
  if (verb !== 'GET') return false;
  // Unapproved advisors and listings that are not online.
  const status = query.get('status');
  return query.has('all') || (!!status && status !== 'active');
}

const ADMIN_ROLES = new Set(['Admin', 'SuperAdmin', '5', '6']);
const ACTIVE = new Set(['Active', '0']);
const KEEP_MS = 60_000;
const known = new Map<string, number>();

/** 200 for an administrator, otherwise the HTTP status to answer with. */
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

export const ADMIN_PROBLEMS = {
  401: 'Sign in to Admin first.',
  403: 'Only administrators can do this.',
  503: 'The sign-in service cannot be reached right now.'
} as const;
