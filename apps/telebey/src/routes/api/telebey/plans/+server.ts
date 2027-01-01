import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { lookAgain } from '$lib/server/homenet';
import { createPlan, forEverybody, listPlans } from '$lib/server/telebeyStore';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ url }) => {
  const includeInactive = url.searchParams.has('all');
  const all = await listPlans(includeInactive);
  if (includeInactive) return json({ items: all });
  const items = all.map(forEverybody);
  const of = (kind: string) => items.filter((p) => p.kind === kind);
  // Kept apart, so nobody orders a top-up without a line, or home internet without an address.
  return json({ items: of('plan'), topups: of('topup'), homenet: of('homenet') });
};

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const item = await createPlan(body, 'admin');
    if (item.kind === 'homenet') await lookAgain(); // who waits can order from now on
    return json({ item }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not create plan.');
  }
};
