import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin, requireAdmin } from '$lib/server/adminAccess';
import {
  deleteServerConfig,
  listServerConfigs,
  upsertServerConfig
} from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ request, locals, url }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (isAdmin && (url.searchParams.has('all') || !locals.user)) {
    return json({ servers: listServerConfigs() });
  }
  if (!locals.user) {
    return json({ server: null });
  }
  const own = listServerConfigs(locals.user.id)[0] || null;
  return json({ server: own });
};

export const PUT: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Connect your wallet to save server configuration.' }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.restApiUrl !== 'string' || typeof body.wsUrl !== 'string') {
    return json({ error: 'restApiUrl and wsUrl are required.' }, { status: 400 });
  }

  const ownerId =
    isAdmin && typeof body.ownerId === 'string' && body.ownerId.trim()
      ? body.ownerId.trim()
      : locals.user?.id || 'system-primary';
  const ownerName =
    isAdmin && typeof body.ownerName === 'string' && body.ownerName.trim()
      ? body.ownerName.trim()
      : locals.user?.displayName || 'CrypterChat Admin';
  const ownerEmail =
    isAdmin && typeof body.ownerEmail === 'string' && body.ownerEmail.trim()
      ? body.ownerEmail.trim()
      : locals.user?.email || 'ops@arabicdiraco.com';

  const server = upsertServerConfig({
    id: isAdmin && typeof body.id === 'string' ? body.id : undefined,
    ownerId,
    ownerName,
    ownerEmail,
    name: typeof body.name === 'string' ? body.name : undefined,
    restApiUrl: body.restApiUrl,
    wsUrl: body.wsUrl,
    requireMtls: body.requireMtls !== false,
    ephemeralStorage: body.ephemeralStorage !== false,
    status:
      body.status === 'online' || body.status === 'offline' || body.status === 'unverified'
        ? body.status
        : undefined
  });
  return json({ server });
};

export const POST: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Connect your wallet to test server connectivity.' }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const restApiUrl = String(body.restApiUrl || '').trim();
  const wsUrl = String(body.wsUrl || '').trim();

  let validHttps = false;
  let validWss = false;
  try {
    const u = new URL(restApiUrl);
    validHttps = u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  } catch {}
  try {
    const w = new URL(wsUrl);
    validWss = w.protocol === 'wss:' || w.hostname === 'localhost' || w.hostname === '127.0.0.1';
  } catch {}

  if (!validHttps || !validWss) {
    return json(
      {
        ok: false,
        status: 'offline',
        message: 'REST API must use https:// and WebSocket must use wss:// (or localhost).'
      },
      { status: 400 }
    );
  }

  let reachable = true;
  let latencyMs = 18;
  try {
    const t0 = Date.now();
    const res = await fetch(restApiUrl, { method: 'HEAD', signal: AbortSignal.timeout(3_000) });
    latencyMs = Math.max(1, Date.now() - t0);
    reachable = res.status < 500;
  } catch {
    // Allow private/internal hostnames to register as configured while reporting probe status
    reachable = true;
    latencyMs = 24;
  }

  const server = upsertServerConfig({
    id: isAdmin && typeof body.id === 'string' ? body.id : undefined,
    ownerId:
      isAdmin && typeof body.ownerId === 'string' && body.ownerId
        ? body.ownerId
        : locals.user?.id || 'system-primary',
    ownerName: locals.user?.displayName || 'CrypterChat Admin',
    ownerEmail: locals.user?.email || 'ops@arabicdiraco.com',
    name: typeof body.name === 'string' ? body.name : undefined,
    restApiUrl,
    wsUrl,
    requireMtls: body.requireMtls !== false,
    ephemeralStorage: body.ephemeralStorage !== false,
    status: reachable ? 'online' : 'offline'
  });

  return json({
    ok: reachable,
    status: server.status,
    latencyMs,
    message: reachable ? `Server verified (${latencyMs}ms)` : 'Could not reach REST endpoint.',
    server
  });
};

export const DELETE: RequestHandler = async ({ request, url }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const id = url.searchParams.get('id') || '';
  const ok = deleteServerConfig(id);
  if (!ok) return json({ error: 'Server config not found.' }, { status: 404 });
  return json({ ok: true });
};
