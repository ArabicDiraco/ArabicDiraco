import type { PageServerLoad } from './$types';
import { listNews } from '$lib/server/homenetStore';
import { getFeedNews } from '$lib/server/news/rss';

const ABOUT_HOMES =
  /\b(real estate|property (market|prices?|developers?|sales|fund)|hous(ing|e prices)|home (prices?|sales|buyers?)|homebuyers?|homebuilders?|homeowners?|mortgages?|landlords?|tenants?|rents|rental|REITs?|Emaar|Damac|Nakheel|Aldar)\b/i;

/** HomeNet's own articles, and what the news sources of this site write about homes. */
export const load: PageServerLoad = async () => {
  const [articles, stories] = await Promise.all([listNews(), getFeedNews().catch(() => [])]);
  return { articles, stories: stories.filter((s) => ABOUT_HOMES.test(`${s.title} ${s.summary ?? ''}`)).slice(0, 12) };
};
