import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createStore, listStores } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ url }) => {
  const items = await listStores(url.searchParams.has('all'));
  return json({ items });
};

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const item = await createStore(body, 'admin');
    return json({ item }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not add store.');
  }
};
