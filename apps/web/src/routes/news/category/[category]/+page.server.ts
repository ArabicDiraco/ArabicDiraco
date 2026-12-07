import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const category = params.category;
  const page = parseInt(url.searchParams.get('page') || '1', 10);

  const articlesRes = await locals.arabicdiraco.getNews({
    category,
    page,
    pageSize: 12
  }).catch(() => ({ items: [], totalCount: 0, page: 1, pageSize: 12 }));

  return {
    category,
    articles: articlesRes.items,
    totalCount: articlesRes.totalCount,
    currentPage: page,
    pageSize: 12
  };
};
