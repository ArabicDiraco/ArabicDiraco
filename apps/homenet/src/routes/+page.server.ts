import type { PageServerLoad } from './$types';
import { getUserFavorites, listAgents, listProperties, listSavedSearches } from '$lib/server/homenetStore';
import { localizeAgent, localizeProperty } from '$lib/server/localize';
import { blockedBy, optionalProfile } from '$lib/server/session';
import { currentSettings } from '$lib/server/settingsStore';
import { loadCmsPage } from '$lib/server/cms';

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
  const purpose = url.searchParams.get('purpose') || 'all';
  const category = url.searchParams.get('category') || 'all';
  const city = url.searchParams.get('city') || 'all';
  const q = url.searchParams.get('q') || '';

  const beds = Number(url.searchParams.get('beds')) || 0;
  const minPrice = Number(url.searchParams.get('min')) || 0;
  const maxPrice = Number(url.searchParams.get('max')) || 0;

  const profile = await optionalProfile(locals);
  const [allProperties, agents, cmsHome, favoriteIds, savedSearches, blocked] = await Promise.all([
    listProperties({ status: 'active' }),
    listAgents(),
    loadCmsPage(fetch, 'home', locals.lang),
    locals.user ? getUserFavorites(locals.user.id) : ([] as string[]),
    locals.user ? listSavedSearches(locals.user.id) : [],
    blockedBy(profile)
  ]);

  const properties = allProperties.filter((p) => !p.ownerId || !blocked.has(p.ownerId));
  const lang = locals.lang;
  return {
    // Only what the cards and the search need: every home is in this page.
    properties: properties.map((p) => ({
      ...localizeProperty(p, lang),
      description: '',
      amenities: [],
      images: p.images.slice(0, 1),
      ar: {}
    })),
    agents: agents.map((a) => localizeAgent(a, lang)),
    cmsHome,
    favoriteIds,
    savedSearches,
    homeStyle: profile?.homeStyle ?? currentSettings().style,
    initialFilter: { purpose, category, city, q, beds, minPrice, maxPrice }
  };
};
