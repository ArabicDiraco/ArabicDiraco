import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createProfile, listProfiles } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async () => {
  const items = await listProfiles();
  return json({ items });
};

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const item = await createProfile(body, 'admin');
    return json({ item }, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not create profile.' }, { status: 400 });
  }
};
