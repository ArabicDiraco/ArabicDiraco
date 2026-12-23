import type { PageServerLoad } from './$types';
import { listNews } from '$lib/server/homenetStore';
import { byDate, getFeedNews, PROPERTY_SOURCES } from '$lib/server/news/rss';

const ABOUT_HOMES =
  /\b(real estate|property (market|prices?|developers?|sales|fund)|hous(ing|e prices)|home (prices?|sales|buyers?)|homebuyers?|homebuilders?|homeowners?|mortgages?|landlords?|tenants?|rents|rental|REITs?|Emaar|Damac|Nakheel|Aldar)\b/i;

/** HomeNet's own articles, and what the news sources of this site write about homes. */
export const load: PageServerLoad = async () => {
  const [articles, property, others] = await Promise.all([
    listNews(),
    getFeedNews({}, PROPERTY_SOURCES).catch(() => []),
    getFeedNews().catch(() => [])
  ]);
  const about = others.filter((s) => ABOUT_HOMES.test(`${s.title} ${s.summary ?? ''}`) && !property.some((p) => p.id === s.id));
  return { articles, stories: [...property, ...about].sort(byDate).slice(0, 18) };
};
