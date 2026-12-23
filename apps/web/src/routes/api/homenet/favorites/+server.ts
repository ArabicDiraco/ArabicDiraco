import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getUserFavorites, listProperties, toggleFavorite } from '$lib/server/homenetStore';

/** A member's saved homes; or, with `?ids=a,b`, the homes a visitor without an account saved in their own browser. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const asked = url.searchParams.get('ids');
  if (asked !== null) {
    const ids = new Set(asked.split(',').slice(0, 200));
    const homes = (await listProperties({ status: 'active' })).filter((p) => ids.has(p.id));
    return json({ homes }, { headers: { 'cache-control': 'no-store' } });
  }
  if (!locals.user) return json({ items: [] });
  const items = await getUserFavorites(locals.user.id);
  return json({ items }, { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async ({ locals, request }) => {
  if (!locals.user) return json({ error: 'Sign in to save properties.' }, { status: 401 });
  const body = await request.json().catch(() => null);
  const propertyId = String(body?.propertyId ?? '').trim();
  if (!propertyId) return json({ error: 'Missing propertyId.' }, { status: 400 });
  const saved = await toggleFavorite(locals.user.id, propertyId);
  return json({ saved, propertyId });
};
