import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appHeaders } from '$lib/server/appFeed';
import { appBook } from '$lib/server/appPlaces';

export const GET: RequestHandler = async ({ locals }) => {
  const found = await locals.arabicdiraco.getBooks({ page: 1, pageSize: 100 }).catch(() => null);
  if (!found) return json({ error: 'The books are not available.' }, { status: 503, headers: { 'cache-control': 'no-store' } });
  return json({ books: found.items.map(appBook) }, { headers: appHeaders });
};
