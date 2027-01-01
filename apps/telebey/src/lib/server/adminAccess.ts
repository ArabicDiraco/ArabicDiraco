import { createHash } from 'node:crypto';
import type { RequestEvent } from '@sveltejs/kit';
import { acting } from './acting';
import { checkPass } from './adminDoor';
import { linkReady, readLink } from './adminLink';
import { diracoApiUrl } from './cms';
import { hadTooMany, tooMany, tooManyBy } from './limit';
import { note } from './securityLog';

/**
 * Who may use the admin part of the Telebey ApiGate & Open5GS Router API.
 *
 * Three things have to be right, each on its own: the request is signed by Admin's own server (adminLink.ts), the access token
 * belongs to an active administrator according to the Arabic Diraco API /api/v1/auth/me (asked on first use, then again every
 * minute), and that administrator passed the second step (adminDoor.ts). Everybody else who uses Admin, such as an editor, takes that
 * second step too, but nothing here opens for them.
 */

const PUBLIC_OR_MEMBER: Record<string, string[]> = {
  '/api/telebey/health': ['GET'],
  '/api/telebey/checkout': ['GET'],
  '/api/telebey/plans': ['GET'],
  '/api/telebey/products': ['GET'],
  '/api/telebey/catalog/media/[id]': ['GET'],
  '/api/telebey/stores': ['GET'],
  '/api/telebey/countries': ['GET'],
  '/api/telebey/community': ['GET', 'POST'],
  '/api/telebey/community/[id]': ['DELETE'],
  '/api/telebey/community/[id]/replies': ['POST'],
  '/api/telebey/community/[id]/like': ['POST'],
  '/api/telebey/community/[id]/vote': ['POST'],
  '/api/telebey/community/[id]/solve': ['POST'],
  '/api/telebey/community/[id]/report': ['POST'],
  '/api/telebey/community/groups/[slug]/join': ['POST'],
  '/api/telebey/community/members/[id]/follow': ['POST'],
  '/api/telebey/community/private': ['GET', 'POST'],
  '/api/telebey/community/private/[conversationId]': ['GET'],
  '/api/telebey/messages': ['GET', 'POST'],
  '/api/telebey/livechat/messages': ['POST'],
  '/api/telebey/livechat/conversations/[id]': ['GET'],
  '/api/telebey/livechat/conversations/[id]/stream': ['GET'],
  '/api/telebey/livechat/conversations/[id]/close': ['POST'],
  '/api/telebey/wishlist': ['GET', 'POST', 'DELETE'],
  '/api/telebey/profile': ['GET', 'PATCH', 'DELETE'],
  '/api/telebey/devices': ['GET', 'DELETE'],
  '/api/telebey/email': ['GET', 'POST'],
  // Member-or-admin endpoints (enforce member or admin auth inside the route handler)
  '/api/telebey/plans/buy': ['POST'],
  '/api/telebey/sims': ['GET'],
  '/api/telebey/sims/activate': ['POST'],
  '/api/telebey/sims/block': ['POST'],
  '/api/telebey/sims/rename': ['POST'],
  '/api/telebey/sims/remove': ['POST'],
  '/api/telebey/sims/refresh': ['POST'],
  '/api/telebey/usage': ['GET'],
  '/api/telebey/notices': ['GET', 'PATCH'],
  '/api/telebey/coverage': ['GET'],
  '/api/telebey/orders': ['GET', 'POST'],
  '/api/telebey/orders/[id]/pay': ['POST'],
  '/api/telebey/orders/[id]/cancel': ['POST'],
  // HomeNet, and the companies of customers. Whose it is, is checked in homenet.ts and business.ts
  '/api/telebey/homenet': ['GET', 'POST'],
  '/api/telebey/homenet/order': ['POST'],
  '/api/telebey/homenet/homes/[id]': ['POST'],
  '/api/telebey/companies': ['GET', 'POST'],
  '/api/telebey/companies/[id]': ['GET', 'PATCH', 'DELETE'],
  '/api/telebey/companies/[id]/people': ['POST'],
  '/api/telebey/companies/[id]/lines': ['POST'],
  '/api/telebey/sims/ask': ['POST'],
  // Telebey Cloud
  '/api/telebey/cloud': ['GET'],
  '/api/telebey/cloud/upload': ['POST'],
  '/api/telebey/cloud/folders': ['POST'],
  '/api/telebey/cloud/action': ['POST'],
  '/api/telebey/cloud/file/[hash]': ['GET'],
  '/api/telebey/cloud/thumb/[hash]': ['GET', 'PUT'],
  '/api/telebey/cloud/zip': ['GET', 'POST'],
  '/api/telebey/cloud/notifications': ['GET', 'PATCH', 'DELETE'],
  '/api/telebey/cloud/apikey': ['GET', 'POST', 'DELETE'],
  '/api/telebey/cloud/share/[hash]/unlock': ['POST'],
  '/api/telebey/cloud/v1/user': ['GET'],
  '/api/telebey/cloud/v1/files': ['GET'],
  '/api/telebey/cloud/v1/folders': ['GET', 'POST'],
  '/api/telebey/cloud/v1/upload': ['POST'],
  '/api/telebey/cloud/v1/file/[hash]': ['GET'],
  // Telebey Cloud — Resumable uploads, Wireless QR drop, SSE live sync, File Requests, Versions, Comments, Activity
  '/api/telebey/cloud/uploads/init': ['POST'],
  '/api/telebey/cloud/uploads/[id]': ['GET', 'HEAD', 'PATCH', 'DELETE'],
  '/api/telebey/cloud/uploads/[id]/complete': ['POST'],
  '/api/telebey/cloud/wireless': ['GET', 'POST', 'DELETE'],
  '/api/telebey/cloud/wireless/[token]': ['GET', 'POST'],
  '/api/telebey/cloud/events': ['GET'],
  '/api/telebey/cloud/requests': ['GET', 'POST', 'PATCH', 'DELETE'],
  '/api/telebey/cloud/requests/[hash]': ['GET', 'POST', 'PUT'],
  '/api/telebey/cloud/versions/[hash]': ['GET', 'POST', 'DELETE'],
  '/api/telebey/cloud/comments/[hash]': ['GET', 'POST', 'DELETE'],
  '/api/telebey/cloud/activity': ['GET'],
  // Telebey Cloud — AI Models & Datasets catalog (public read/download; member auth checked in handlers for publish/save/delete)
  '/api/telebey/cloud/models': ['GET', 'POST'],
  '/api/telebey/cloud/models/[slug]': ['GET', 'POST', 'DELETE'],
  '/api/telebey/cloud/models/[slug]/download': ['GET'],
  '/api/telebey/cloud/datasets': ['GET', 'POST'],
  '/api/telebey/cloud/datasets/[slug]': ['GET', 'POST', 'DELETE'],
  '/api/telebey/cloud/datasets/[slug]/download': ['GET']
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

/** Where an administrator does the second step, so that can't be asked for yet. */
const DOOR = '/api/telebey/admin/door';
/** Admin's server tells here what it saw at the password. Nobody is signed in then. */
const REPORT = '/api/telebey/admin/report';

/** What can't be undone, costs money or opens a door for others. For these the second step has to be from the last ten minutes. */
const FRESH: Record<string, string[]> = {
  '/api/telebey/admin/people': ['POST'],
  '/api/telebey/orders/[id]/refund': ['POST'],
  '/api/telebey/customers': ['DELETE'],
  '/api/telebey/devices': ['DELETE'],
  '/api/telebey/company': ['PUT'],
  '/api/telebey/companies/admin': ['POST'],
  '/api/telebey/geo': ['PUT'],
  '/api/telebey/firewall': ['POST'],
  '/api/telebey/subscribers': ['POST'],
  '/api/telebey/subscribers/[imsi]': ['PATCH', 'DELETE'],
  '/api/telebey/subscribers/[imsi]/keys': ['POST'],
  '/api/telebey/sims/[id]': ['DELETE'],
  '/api/telebey/supplier/[id]': ['PUT', 'DELETE'],
  '/api/telebey/cloud/admin': ['PUT', 'POST'],
  '/api/telebey/waitlist': ['POST'],
  '/api/telebey/vault': ['POST'],
  '/api/telebey/backups': ['POST'],
  '/api/telebey/security/incidents/[id]': ['POST']
};

const ADMIN_ROLES = new Set(['Admin', 'SuperAdmin']);
const ACTIVE = new Set(['Active', '0']);
const KEEP_MS = 60_000;
const known = new Map<string, { until: number; who: App.Staff }>();
/** The API sends a role as a number or as a word. */
const ROLE_NAMES = ['User', 'Creator', 'Journalist', 'Editor', 'Moderator', 'Admin', 'SuperAdmin'];

interface Known {
  /** 200 for an active account, otherwise what to answer with. */
  status: 200 | 401 | 403 | 503;
  who: App.Staff | null;
}
const no = (status: 401 | 403 | 503): Known => ({ status, who: null });

async function whoIs(authorization: string | null): Promise<Known> {
  const token = /^Bearer ([\w.~+/=-]{1,8192})$/i.exec(authorization ?? '')?.[1];
  if (!token) return no(401);

  const id = createHash('sha256').update(token).digest('base64');
  const now = Date.now();
  const found = known.get(id);
  if (found && found.until > now) return { status: 200, who: found.who };
  for (const [key, { until }] of known) if (until <= now) known.delete(key);

  let res: Response;
  try {
    res = await fetch(`${diracoApiUrl()}/api/v1/auth/me`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8_000)
    });
  } catch {
    return no(503);
  }
  if (res.status === 401 || res.status === 403 || res.status === 404) return no(401);
  if (!res.ok) return no(503);
  const user = (await res.json().catch(() => null)) as { id?: unknown; username?: unknown; email?: unknown; role?: unknown; status?: unknown } | null;
  if (!user?.id || (user.status !== undefined && !ACTIVE.has(String(user.status)))) return no(403);
  const role = ROLE_NAMES[/^\d$/.test(String(user.role)) ? Number(user.role) : -1] ?? String(user.role ?? 'User').slice(0, 40);
  const who = { id: String(user.id).slice(0, 80), name: String(user.username || user.email || user.id).slice(0, 80), role, admin: ADMIN_ROLES.has(role) };
  known.set(id, { until: now + KEEP_MS, who });
  return { status: 200, who };
}

const PROBLEMS = {
  401: 'Sign in to Admin first.',
  403: 'Only administrators can do this.',
  503: 'The sign-in service cannot be reached right now.'
} as const;

/** Null: come in. Otherwise what to answer with. With a `code` Admin knows what to ask for. */
export interface Refusal { status: number; error: string; code?: string }

/** Decides about one request. Only here `locals.admin` is set. */
export async function adminVerdict(event: RequestEvent, authorization: string | null): Promise<Refusal | null> {
  const { link, from } = await readLink(event);
  if (link === 'missing') return { status: 503, error: 'Admin isn’t connected to the site yet. Put the same ADMIN_LINK_SECRET in the settings of both.' };
  if (link === 'bad') {
    // Only somebody who has a key is worth a line in the log. Without one it's just a wrong address.
    if (authorization && !tooMany(event, 'wrong admin link', 20)) void note('admin.wrong-link', { address: from.address, target: event.url.pathname });
    return { status: 401, error: PROBLEMS[401] };
  }
  if (event.route.id === REPORT) return linkReady() ? null : { status: 404, error: 'Not found.' };

  // Guessing keys ends after a while.
  if (authorization && hadTooMany(event, 'wrong admin keys', 300)) return { status: 401, error: PROBLEMS[401] };
  const { status, who } = await whoIs(authorization);
  if (!who) {
    if (authorization && status !== 503) tooMany(event, 'wrong admin keys', 300);
    return { status, error: PROBLEMS[status as 401 | 403 | 503] };
  }
  if (event.route.id === DOOR) {
    event.locals.staff = who;
    return null;
  }
  if (!who.admin) {
    if (!tooManyBy(who.id, 'not an administrator', 5)) void note('admin.not-allowed', { who: who.name, address: from.address, target: event.url.pathname });
    return { status: 403, error: PROBLEMS[403] };
  }

  const pass = await checkPass(who, event.request.headers.get('x-telebey-pass'), from);
  if (pass === 'outside') return { status: 401, error: 'Do the second step first.', code: 'SECOND_STEP' };
  if (pass !== 'fresh' && FRESH[event.route.id ?? '']?.includes(event.request.method)) return { status: 401, error: 'Do the second step again for this.', code: 'CONFIRM' };
  event.locals.admin = who;
  const now = acting.getStore();
  if (now) Object.assign(now, { admin: who, address: from.address });
  return null;
}
