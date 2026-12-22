import type { PageServerLoad } from './$types';
import { getAgents, getProperties, getStats } from '$lib/server/homenetApi';
import { getUserFavorites, listNews, listSavedSearches } from '$lib/server/homenetStore';
import { localizeAgent, localizeNews, localizeProperty } from '$lib/server/localize';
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
  const [allProperties, agents, stats, cmsHome, favoriteIds, news, savedSearches, blocked] = await Promise.all([
    getProperties(fetch, { status: 'active' }),
    getAgents(fetch),
    getStats(fetch),
    loadCmsPage(fetch, 'home', locals.lang),
    locals.user ? getUserFavorites(locals.user.id) : ([] as string[]),
    listNews().catch(() => []),
    locals.user ? listSavedSearches(locals.user.id) : [],
    blockedBy(profile)
  ]);

  const properties = allProperties.filter((p) => !p.ownerId || !blocked.has(p.ownerId));
  const lang = locals.lang;
  const cities = [...new Set(properties.map((p) => p.city).filter(Boolean))].sort();

  return {
    properties: properties.map((p) => localizeProperty(p, lang)),
    agents: agents.map((a) => localizeAgent(a, lang)),
    stats,
    cities,
    cmsHome,
    favoriteIds,
    savedSearches,
    homeStyle: profile?.homeStyle ?? currentSettings().style,
    news: news.slice(0, 3).map((n) => localizeNews(n, lang)),
    initialFilter: { purpose, category, city, q, beds, minPrice, maxPrice }
  };
};
