import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deletePlan, getPlan, updatePlan } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async ({ params }) => {
  const item = await getPlan(params.id);
  if (!item) return json({ error: 'Plan not found.' }, { status: 404 });
  return json({ item });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
  try {
    const body = await request.json();
    const item = await updatePlan(params.id, body, 'admin');
    if (!item) return json({ error: 'Plan not found.' }, { status: 404 });
    return json({ item });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not update plan.' }, { status: 400 });
  }
};

export const DELETE: RequestHandler = async ({ params }) => {
  const ok = await deletePlan(params.id, 'admin');
  if (!ok) return json({ error: 'Plan not found.' }, { status: 404 });
  return json({ deleted: true });
};
