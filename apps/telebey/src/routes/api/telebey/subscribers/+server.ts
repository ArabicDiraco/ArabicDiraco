import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listSubscribers, upsertSubscriber } from '$lib/server/telebeyStore';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async () => {
  const items = await listSubscribers();
  return json({ items });
};

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const item = await upsertSubscriber(body, 'admin');
    return json({ item }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not provision subscriber.');
  }
};
