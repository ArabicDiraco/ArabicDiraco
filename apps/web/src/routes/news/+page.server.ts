import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const tag = url.searchParams.get('tag') || undefined;
  const query = url.searchParams.get('q')?.trim() || undefined;
  const pageSize = 12;

  const [articlesRes, featured, breaking] = await Promise.all([
    locals.arabicdiraco.getNews({ page, pageSize, tag, query }).catch(() => ({ items: [], totalCount: 0, page: 1, pageSize })),
    locals.arabicdiraco.getFeaturedNews().catch(() => []),
    locals.arabicdiraco.getBreakingNews(5).catch(() => [])
  ]);

  return {
    articles: articlesRes.items,
    totalCount: articlesRes.totalCount,
    currentPage: page,
    pageSize,
    selectedTag: tag,
    query: query ?? '',
    featured,
    breaking
  };
};
