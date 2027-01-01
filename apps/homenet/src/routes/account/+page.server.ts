import type { Actions, PageServerLoad } from './$types';
import { listConversations } from '$lib/server/accountStore';
import {
  deleteSavedSearch,
  getUserFavorites,
  listLeadsFor,
  listProperties,
  listSavedSearches
} from '$lib/server/homenetStore';
import { localizeProperty } from '$lib/server/localize';
import { requireProfile } from '$lib/server/session';

export const load: PageServerLoad = async ({ locals }) => {
  const profile = await requireProfile(locals);
  const [favoriteIds, active, searches, own, leads, conversations] = await Promise.all([
    getUserFavorites(locals.user!.id),
    listProperties({ status: 'active' }),
    listSavedSearches(locals.user!.id),
    listProperties({ ownerId: profile.id, includeAllStatuses: true }),
    listLeadsFor(profile.id),
    listConversations(profile.id)
  ]);
  const saved = active.filter((p) => favoriteIds.includes(p.id));
  return {
    saved: saved.slice(0, 3).map((p) => localizeProperty(p, locals.lang)),
    savedCount: saved.length,
    searches,
    listingCount: own.length,
    requestCount: leads.length,
    chatCount: conversations.length
  };
};

export const actions: Actions = {
  removeSearch: async ({ locals, request }) => {
    await requireProfile(locals);
    await deleteSavedSearch(String((await request.formData()).get('id') ?? ''), locals.user!.id);
  }
};
