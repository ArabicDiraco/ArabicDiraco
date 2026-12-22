import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createCountry, listCountries } from '$lib/server/telebeySiteStore';

export const GET: RequestHandler = async ({ url }) => {
  const items = await listCountries(url.searchParams.has('all'));
  return json({ items });
};

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const item = await createCountry(body, 'admin');
    return json({ item }, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not add country.' }, { status: 400 });
  }
};
