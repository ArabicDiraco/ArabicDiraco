import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
  const page = parseInt(url.searchParams.get('page') || '1', 10);
  const tag = url.searchParams.get('tag') || undefined;

  const [articlesRes, featured, breaking] = await Promise.all([
    locals.arabicdiraco.getNews({ page, pageSize: 12, tag }).catch(() => ({ items: [], totalCount: 0, page: 1, pageSize: 12 })),
    locals.arabicdiraco.getFeaturedNews().catch(() => []),
    locals.arabicdiraco.getBreakingNews(5).catch(() => [])
  ]);

  return {
    articles: articlesRes.items,
    totalCount: articlesRes.totalCount,
    currentPage: page,
    pageSize: 12,
    selectedTag: tag,
    featured,
    breaking
  };
};
