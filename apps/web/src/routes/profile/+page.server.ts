import { redirect } from '@sveltejs/kit';
import type { SavedItem, UserHistoryItem, UserSubscription } from '@arabicdiraco/sdk';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    throw redirect(303, '/login?redirectTo=/profile');
  }

  const api = locals.arabicdiraco;
  const [saved, history, subscription] = await Promise.all([
    api.getSavedItems(undefined, 1, 6).catch(() => ({ items: [] as SavedItem[], totalCount: 0 })),
    api.getUserHistory(1, 10).catch(() => ({ items: [] as UserHistoryItem[], totalCount: 0 })),
    api.getMySubscription().catch(() => null as UserSubscription | null)
  ]);

  return {
    user: locals.user,
    saved: saved.items,
    savedCount: saved.totalCount,
    history: history.items,
    subscription
  };
};
