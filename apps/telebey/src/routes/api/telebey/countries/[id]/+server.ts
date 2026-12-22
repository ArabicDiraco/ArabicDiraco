import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteCountry } from '$lib/server/telebeySiteStore';

export const DELETE: RequestHandler = async ({ params }) => {
  const ok = await deleteCountry(params.id, 'admin');
  if (!ok) return json({ error: 'Country not found.' }, { status: 404 });
  return json({ deleted: true });
};
