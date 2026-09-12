import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const [homeFeed, breakingNews, featuredNews, trending, radioStations] = await Promise.all([
    locals.w1.getHomeFeed().catch(() => null),
    locals.w1.getBreakingNews(5).catch(() => []),
    locals.w1.getFeaturedNews().catch(() => []),
    locals.w1.getTrending().catch(() => []),
    locals.w1.getRadioStations().catch(() => [])
  ]);

  return {
    homeFeed,
    breakingNews,
    featuredNews,
    trending,
    radioStations
  };
};
