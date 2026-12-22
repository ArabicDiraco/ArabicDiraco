import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteSubscriber, getSubscriber, upsertSubscriber } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async ({ params }) => {
  const item = await getSubscriber(params.imsi);
  if (!item) return json({ error: 'Subscriber not found.' }, { status: 404 });
  return json({ item });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
  try {
    const body = await request.json();
    const item = await upsertSubscriber({ ...body, imsi: params.imsi }, 'admin');
    return json({ item });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not update subscriber.' }, { status: 400 });
  }
};

export const DELETE: RequestHandler = async ({ params }) => {
  const ok = await deleteSubscriber(params.imsi, 'admin');
  if (!ok) return json({ error: 'Subscriber not found.' }, { status: 404 });
  return json({ deleted: true });
};
