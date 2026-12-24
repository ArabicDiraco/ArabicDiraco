import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { ARABIC, categoryHref, newsCategories } from '$lib/news/articleView';
import { getFeedNews, mixedPage } from '$lib/server/news/rss';
import { indexArticles } from '$lib/server/news/articleStore';

/** What people type for a subject that has another address. */
const OTHER_NAMES: Record<string, string> = { analysis: 'opinion', opinions: 'opinion', tech: 'technology', economy: 'business', arts: 'culture', ar: ARABIC, all: '' };

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const category = params.category.toLowerCase();
  const address = Object.hasOwn(OTHER_NAMES, category) ? OTHER_NAMES[category] : category;
  if (address !== params.category) throw redirect(301, categoryHref(address) + url.search);
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const query = url.searchParams.get('q')?.trim() || undefined;
  const pageSize = 12;

  const feed = await getFeedNews({ category, query });

  const [articlesRes, featured] = await Promise.all([
    mixedPage((count) => locals.arabicdiraco.getNews({ category, page: 1, pageSize: count, query }), feed, page, pageSize),
    locals.arabicdiraco.getNews({ category, featuredOnly: true, pageSize: 8 }).catch(() => ({ items: [] }))
  ]);

  // Our newsroom can have subjects of its own. One that nobody writes about does not exist.
  if (!articlesRes.totalCount && !query && !newsCategories.some((c) => c.slug === category)) throw error(404, 'We don’t have this news section.');

  void indexArticles(featured.items ?? []);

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
