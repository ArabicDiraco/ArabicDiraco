import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin } from '$lib/server/adminAccess';
import {
  createStandaloneApiKey,
  generateApiKeyForOwner,
  getApiKeyByOwner,
  listApiKeys,
  revokeApiKey,
  updateApiKey
} from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ request, locals, url }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (isAdmin && (url.searchParams.has('all') || !locals.user)) {
    return json({ keys: listApiKeys() });
  }
  if (!locals.user) {
    return json({ error: 'Connect your wallet to view your server API key.' }, { status: 401 });
  }
  const key = getApiKeyByOwner(locals.user.id);
  return json({ key });
};

export const POST: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  if (isAdmin && body.standalone) {
    const key = createStandaloneApiKey({
      label: typeof body.label === 'string' ? body.label : 'CrypterChat Server Key',
      ownerName: typeof body.ownerName === 'string' ? body.ownerName : 'Admin Provisioned',
      ownerEmail: typeof body.ownerEmail === 'string' ? body.ownerEmail : 'ops@arabicdiraco.com',
      accessScopes: Array.isArray(body.accessScopes) ? body.accessScopes.map(String) : undefined,
      allowedIps: Array.isArray(body.allowedIps) ? body.allowedIps.map(String) : undefined
    });
    return json({ key }, { status: 201 });
  }

  if (!locals.user) {
    return json({ error: 'Connect your wallet to generate a server API key.' }, { status: 401 });
  }

  const key = generateApiKeyForOwner({
    ownerId: locals.user.id,
    ownerName: locals.user.displayName,
    ownerEmail: locals.user.email,
    label: typeof body.label === 'string' ? body.label : undefined
  });
  return json({ key }, { status: 201 });
};

export const PATCH: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) {
    return json({ error: 'Connect your wallet first.' }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const updated = updateApiKey(locals.user.id, {
    status: body.status === 'active' || body.status === 'inactive' ? body.status : undefined,
    allowedIps: Array.isArray(body.allowedIps)
      ? body.allowedIps.map((ip) => String(ip).trim()).filter(Boolean)
      : undefined,
    accessScopes: Array.isArray(body.accessScopes)
      ? body.accessScopes.map((s) => String(s).trim()).filter(Boolean)
      : undefined,
    label: typeof body.label === 'string' ? body.label : undefined
  });
  if (!updated) return json({ error: 'No API key found for your account.' }, { status: 404 });
  return json({ key: updated });
};

export const DELETE: RequestHandler = async ({ locals }) => {
  if (!locals.user) {
    return json({ error: 'Connect your wallet first.' }, { status: 401 });
  }
  revokeApiKey(locals.user.id);
  return json({ ok: true });
};
