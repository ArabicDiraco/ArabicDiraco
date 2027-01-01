import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getUserFavorites, toggleFavorite } from '$lib/server/homenetStore';

export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ items: [] }, { headers: { 'cache-control': 'no-store' } });
  const items = await getUserFavorites(locals.user.id);
  return json({ items }, { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async ({ locals, request }) => {
  if (!locals.user) return json({ error: 'Sign in to save.' }, { status: 401 });
  const body = await request.json().catch(() => null);
  const propertyId = String(body?.propertyId ?? '').trim();
  if (!propertyId) return json({ error: 'Missing propertyId.' }, { status: 400 });
  const saved = await toggleFavorite(locals.user.id, propertyId);
  if (saved === null) return json({ error: 'Property not found.' }, { status: 404 });
  return json({ saved, propertyId });
};
