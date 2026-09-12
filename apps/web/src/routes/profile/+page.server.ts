import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    throw redirect(303, '/login?redirectTo=/profile');
  }

  const [historyRes, savedRes, subscription] = await Promise.all([
    locals.w1.getUserHistory(1, 10).catch(() => ({ items: [], totalCount: 0 })),
    locals.w1.getSavedItems(undefined, 1, 6).catch(() => ({ items: [], totalCount: 0 })),
    locals.w1.getMySubscription().catch(() => null)
  ]);

  return {
    user: locals.user,
    history: historyRes.items,
    saved: savedRes.items,
    subscription
  };
};
