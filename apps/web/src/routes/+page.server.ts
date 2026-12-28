import type { PageServerLoad } from './$types';
import { getFeedNews, mixedPage } from '$lib/server/news/rss';
import { indexArticles } from '$lib/server/news/articleStore';
import { picksOfToday } from '$lib/server/today';

export const load: PageServerLoad = async ({ locals, url }) => {
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const tag = url.searchParams.get('tag') || undefined;
  const query = url.searchParams.get('q')?.trim() || undefined;
  const pageSize = 12;

  // Asked for first, so it comes in while the stories do.
  const today = page === 1 && !query && !tag ? picksOfToday(locals.arabicdiraco).catch(() => []) : [];

  // Outside stories join the mix, except when filtering by one of our tags
  const feed = tag ? [] : await getFeedNews({ query });

  const [articlesRes, featured, breaking, picks] = await Promise.all([
    mixedPage((count) => locals.arabicdiraco.getNews({ page: 1, pageSize: count, tag, query }), feed, page, pageSize),
    locals.arabicdiraco.getFeaturedNews().catch(() => []),
    locals.arabicdiraco.getBreakingNews(5).catch(() => []),
    today
  ]);

  void indexArticles([...featured, ...breaking]);

  return {
    articles: articlesRes.items,
    totalCount: articlesRes.totalCount,
    currentPage: page,
    pageSize,
    selectedTag: tag,
    query: query ?? '',
    featured,
    breaking,
    picks
  };
};
