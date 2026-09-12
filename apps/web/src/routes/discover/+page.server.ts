import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const [discoveryFeed, trending] = await Promise.all([
    locals.w1.getDiscoveryFeed().catch(() => null),
    locals.w1.getTrending().catch(() => [])
  ]);

  return {
    discoveryFeed,
    trending
  };
};
