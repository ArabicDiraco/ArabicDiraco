import type { SitePodcast } from '$lib/listen';
import { newestEpisodes } from '$lib/server/listen/shows';
import type { PageServerLoad } from './$types';

const PAGE = 24;
const DAY = 86_400_000;

export const load: PageServerLoad = async ({ locals, url }) => {
  const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const category = url.searchParams.get('category') || undefined;
  const query = url.searchParams.get('q')?.trim() || undefined;
  const filtered = !!category || !!query;
  const none = { items: [], totalCount: 0 };

  const [found, all, newest] = await Promise.all([
    locals.arabicdiraco.getPodcasts({ page, pageSize: PAGE, category, query }).catch(() => none),
    locals.arabicdiraco.getPodcasts({ page: 1, pageSize: 200 }).catch(() => none),
    filtered || page > 1 ? [] : newestEpisodes(8)
  ]);
  const shows = all.items as SitePodcast[];

  const kinds = new Map<string, number>();
  for (const { category: name } of shows) if (name) kinds.set(name, (kinds.get(name) ?? 0) + 1);

  return {
    shows: found.items as SitePodcast[],
    totalCount: found.totalCount,
    pages: Math.ceil(found.totalCount / PAGE),
    page,
    category,
    query,
    kinds: [...kinds].map(([name, count]) => ({ name, count })),
    newest,
    // Another show every day, so that each gets its turn.
    today: filtered || page > 1 || !shows.length ? null : shows[Math.floor(Date.now() / DAY) % shows.length]
  };
};
