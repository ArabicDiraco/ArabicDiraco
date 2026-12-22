import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createPlan, listPlans } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async ({ url }) => {
  const includeInactive = url.searchParams.has('all');
  const items = await listPlans(includeInactive);
  return json({ items });
};

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const item = await createPlan(body, 'admin');
    return json({ item }, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not create plan.' }, { status: 400 });
  }
};
