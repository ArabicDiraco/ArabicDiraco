import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteProperty, getPropertyByIdOrSlug, updateProperty } from '$lib/server/homenetStore';

export const GET: RequestHandler = async ({ params }) => {
  const property = await getPropertyByIdOrSlug(params.id);
  if (!property) return json({ error: 'Property not found.' }, { status: 404 });
  return json({ property }, { headers: { 'cache-control': 'no-store' } });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const updated = await updateProperty(params.id, body);
  if (!updated) return json({ error: 'Property not found.' }, { status: 404 });
  return json({ property: updated });
};

export const DELETE: RequestHandler = async ({ params }) => {
  await deleteProperty(params.id);
  return json({ deleted: true });
};
