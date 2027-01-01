import type { PageServerLoad } from './$types';
import { ownedBy } from '$lib/server/ownEmail';
import { listOrders } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) return { orders: [] };
  const orders = await listOrders(ownedBy(locals.user));
  return { orders };
};
