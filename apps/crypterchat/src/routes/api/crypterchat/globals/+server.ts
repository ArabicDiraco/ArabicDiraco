import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/adminAccess';
import { getGlobals, updateGlobals } from '$lib/server/crypterStore';

export const GET: RequestHandler = async () => {
  return json({ globals: getGlobals() });
};

export const PATCH: RequestHandler = async ({ request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const updated = updateGlobals(body);
  return json({ globals: updated });
};
