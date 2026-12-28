import type { SavedItem, UserHistoryItem, UserSubscription } from '@arabicdiraco/sdk';
import type { PageServerLoad } from './$types';
import { ensureProfile, profilesAvailable } from '$lib/server/siteProfile';

export const load: PageServerLoad = async ({ locals, url }) => {
  // Without an account the profile is in the visitor's own browser, and the page fills itself in.
  if (!locals.user) return { member: null };

  const api = locals.arabicdiraco;
  const [saved, history, subscription, profile] = await Promise.all([
    api.getSavedItems(undefined, 1, 6).catch(() => ({ items: [] as SavedItem[], totalCount: 0 })),
    api.getUserHistory(1, 50).catch(() => ({ items: [] as UserHistoryItem[], totalCount: 0 })),
    api.getMySubscription().catch(() => null as UserSubscription | null),
    profilesAvailable() ? ensureProfile(locals.user).catch(() => null) : Promise.resolve(null)
  ]);

  return {
    member: {
      user: locals.user,
      profile,
      saved: saved.items,
      savedCount: saved.totalCount,
      history: history.items,
      subscription,
      justSaved: url.searchParams.get('saved') === '1'
    }
  };
};
