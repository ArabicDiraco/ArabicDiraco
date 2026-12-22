import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteStore } from '$lib/server/telebeySiteStore';

export const DELETE: RequestHandler = async ({ params }) => {
  const ok = await deleteStore(params.id, 'admin');
  if (!ok) return json({ error: 'Store not found.' }, { status: 404 });
  return json({ deleted: true });
};
