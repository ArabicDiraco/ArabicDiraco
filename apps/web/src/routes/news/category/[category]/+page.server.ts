import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const category = params.category;
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const query = url.searchParams.get('q')?.trim() || undefined;
  const pageSize = 12;

  const [articlesRes, featured] = await Promise.all([
    locals.arabicdiraco
      .getNews({ category, page, pageSize, query })
      .catch(() => ({ items: [], totalCount: 0, page: 1, pageSize })),
    locals.arabicdiraco.getNews({ category, featuredOnly: true, pageSize: 8 }).catch(() => ({ items: [] }))
  ]);

  return {
    category,
    articles: articlesRes.items,
    featured: featured.items ?? [],
    totalCount: articlesRes.totalCount,
    currentPage: page,
    pageSize,
    query: query ?? ''
  };
};
