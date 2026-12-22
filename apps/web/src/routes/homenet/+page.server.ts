import type { PageServerLoad } from './$types';
import { getHomeNetStats, getUserFavorites, listAgents, listNews, listProperties } from '$lib/server/homenetStore';

export const load: PageServerLoad = async ({ locals, url }) => {
  const purpose = url.searchParams.get('purpose') || 'all';
  const category = url.searchParams.get('category') || 'all';
  const city = url.searchParams.get('city') || 'all';
  const q = url.searchParams.get('q') || '';

  const [properties, agents, stats, favoriteIds, news] = await Promise.all([
    listProperties({ status: 'active' }),
    listAgents(),
    getHomeNetStats(),
    locals.user ? getUserFavorites(locals.user.id).catch(() => [] as string[]) : Promise.resolve([] as string[]),
    listNews().catch(() => [])
  ]);

  const cities = [...new Set(properties.map((p) => p.city).filter(Boolean))].sort();

  return {
    properties,
    agents,
    stats,
    cities,
    favoriteIds,
    news: news.slice(0, 3),
    initialFilter: { purpose, category, city, q }
  };
};
