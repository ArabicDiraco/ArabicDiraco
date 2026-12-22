import type { PageServerLoad } from './$types';
import { listOrders } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) return { serverOrders: [] };
  const serverOrders = await listOrders({ userId: locals.user.id, userEmail: locals.user.email });
  return { serverOrders };
};
