import type { PageServerLoad } from './$types';
import { listOrders } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) return { orders: [] };
  const orders = await listOrders({ userId: locals.user.id, userEmail: locals.user.email });
  return { orders };
};
