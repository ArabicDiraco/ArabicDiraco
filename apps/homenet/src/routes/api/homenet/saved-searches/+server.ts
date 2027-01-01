import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { translate } from '$lib/i18n';
import { createSavedSearch, deleteSavedSearch, listSavedSearches } from '$lib/server/homenetStore';

const MAX_SEARCHES = 50;

export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ items: [] }, { headers: { 'cache-control': 'no-store' } });
  const items = await listSavedSearches(locals.user.id);
  return json({ items }, { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async ({ locals, request }) => {
  if (!locals.user) return json({ error: 'Sign in to save.' }, { status: 401 });
  const body = await request.json().catch(() => null);
  const label = String(body?.label ?? '').trim().slice(0, 120);
  if (!label) return json({ error: 'Search label is required.' }, { status: 400 });
  if ((await listSavedSearches(locals.user.id)).length >= MAX_SEARCHES) {
    return json({ error: translate(locals.lang, 'You have many saved searches. Remove one first.') }, { status: 400 });
  }
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const item = await createSavedSearch({
    userId: locals.user.id,
    label,
    purpose: text(body?.purpose, 10) || 'all',
    category: text(body?.category, 20) || 'all',
    city: text(body?.city, 80),
    query: text(body?.query, 120),
    minBeds: Number(body?.minBeds) || 0,
    minPrice: Number(body?.minPrice) || 0,
    maxPrice: Number(body?.maxPrice) || 0
  });
  return json({ item }, { status: 201 });
};

export const DELETE: RequestHandler = async ({ locals, url }) => {
  if (!locals.user) return json({ error: 'Sign in to save.' }, { status: 401 });
  const id = url.searchParams.get('id')?.trim();
  if (!id) return json({ error: 'Missing id.' }, { status: 400 });
  await deleteSavedSearch(id, locals.user.id);
  return json({ ok: true });
};
