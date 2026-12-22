import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listOrders, listSims } from '$lib/server/telebeyStore';
import { getUserProfile } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals, url }) => {
  if (!locals.user) {
    redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
  }
  const [sims, orders, profile] = await Promise.all([
    listSims({ userId: locals.user.id, userEmail: locals.user.email }),
    listOrders({ userId: locals.user.id, userEmail: locals.user.email }),
    getUserProfile(locals.user)
  ]);
  return { user: locals.user, sims, orders, profile };
};
