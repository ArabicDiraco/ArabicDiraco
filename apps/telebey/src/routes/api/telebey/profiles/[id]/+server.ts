import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteProfile } from '$lib/server/telebeyStore';

export const DELETE: RequestHandler = async ({ params }) => {
  const ok = await deleteProfile(params.id, 'admin');
  if (!ok) return json({ error: 'Profile not found.' }, { status: 404 });
  return json({ deleted: true });
};
