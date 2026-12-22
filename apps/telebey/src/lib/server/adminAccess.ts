import { createHash } from 'node:crypto';
import { diracoApiUrl } from './cms';

/**
 * Who may use the admin part of the Telebey ApiGate & Open5GS Router API.
 *
 * Diraco Admin sends the signed-in administrator's access token. Telebey verifies it against
 * Arabic Diraco API /api/v1/auth/me on first use and caches for 60s.
 */

const PUBLIC_OR_MEMBER: Record<string, string[]> = {
  '/api/telebey/health': ['GET'],
  '/api/telebey/plans': ['GET'],
  '/api/telebey/products': ['GET'],
  '/api/telebey/stores': ['GET'],
  '/api/telebey/countries': ['GET'],
  '/api/telebey/community': ['GET', 'POST'],
  '/api/telebey/community/[id]': ['DELETE'],
  '/api/telebey/community/[id]/replies': ['POST'],
  '/api/telebey/community/[id]/like': ['POST'],
  '/api/telebey/messages': ['GET', 'POST'],
  '/api/telebey/wishlist': ['GET', 'POST', 'DELETE'],
  '/api/telebey/profile': ['GET', 'PATCH'],
  // Member-or-admin endpoints (enforce member or admin auth inside the route handler)
  '/api/telebey/plans/buy': ['POST'],
  '/api/telebey/sims': ['GET'],
  '/api/telebey/sims/activate': ['POST'],
  '/api/telebey/orders': ['GET', 'POST']
};

export function needsAdmin(routeId: string | null, method: string, query: URLSearchParams): boolean {
  if (!routeId?.startsWith('/api/telebey')) return false;
  const verb = method === 'HEAD' ? 'GET' : method;
  if (!PUBLIC_OR_MEMBER[routeId]?.includes(verb)) return true;
  if (
    (routeId === '/api/telebey/plans' || routeId === '/api/telebey/products' || routeId === '/api/telebey/stores') &&
    verb === 'GET' &&
    query.has('all')
  ) {
    return true;
  }
  return false;
}

const ADMIN_ROLES = new Set(['Admin', 'SuperAdmin', '5', '6']);
const ACTIVE = new Set(['Active', '0']);
const KEEP_MS = 60_000;
const known = new Map<string, number>();

/** Returns 200 for an active Diraco Admin, otherwise the HTTP status to answer with. */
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
