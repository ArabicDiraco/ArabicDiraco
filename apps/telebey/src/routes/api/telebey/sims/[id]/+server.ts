import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { manageSim } from '$lib/server/simFlow';
import { deleteSim, forAdmin, getSim } from '$lib/server/telebeyStore';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ params }) => {
  const item = await getSim(params.id);
  if (!item) return json({ error: 'SIM not found.' }, { status: 404 });
  return json({ item: forAdmin(item) });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
  try {
    const body = await request.json();
    const item = await manageSim(params.id, body, 'admin');
    if (!item) return json({ error: 'SIM not found.' }, { status: 404 });
    return json({ item: forAdmin(item) });
  } catch (err) {
    return sorry(err, 'Could not update SIM.');
  }
};

export const DELETE: RequestHandler = async ({ params }) => {
  try {
    const ok = await deleteSim(params.id, 'admin');
    return ok ? json({ deleted: true }) : json({ error: 'SIM not found.' }, { status: 404 });
  } catch (err) {
    return sorry(err, 'Could not delete the SIM.', 409);
  }
};
