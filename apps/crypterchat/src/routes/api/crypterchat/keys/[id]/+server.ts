import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/adminAccess';
import { revokeApiKey, updateApiKey } from '$lib/server/crypterStore';

export const PATCH: RequestHandler = async ({ params, request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const updated = updateApiKey(params.id, {
    status: body.status === 'active' || body.status === 'inactive' ? body.status : undefined,
    allowedIps: Array.isArray(body.allowedIps)
      ? body.allowedIps.map((ip) => String(ip).trim()).filter(Boolean)
      : undefined,
    accessScopes: Array.isArray(body.accessScopes)
      ? body.accessScopes.map((s) => String(s).trim()).filter(Boolean)
      : undefined,
    label: typeof body.label === 'string' ? body.label : undefined
  });
  if (!updated) return json({ error: 'API key not found.' }, { status: 404 });
  return json({ key: updated });
};

export const DELETE: RequestHandler = async ({ params, request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const ok = revokeApiKey(params.id);
  if (!ok) return json({ error: 'API key not found.' }, { status: 404 });
  return json({ ok: true });
};
