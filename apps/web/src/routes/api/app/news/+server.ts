import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { newsCategories } from '$lib/news/articleView';
import { STOCK_SYMBOL } from '$lib/markets/types';
import { appHeaders, appStory } from '$lib/server/appFeed';
import { appConfig } from '$lib/server/appConfig';
import { getFeedNews, getStockNews, mixedPage } from '$lib/server/news/rss';

const PAGE_SIZE = 20;

/** The same mix as the news pages: our stories and outside ones, newest first. */
export const GET: RequestHandler = async ({ locals, url }) => {
  const page = Math.min(50, Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1));
  const wanted = url.searchParams.get('section') || '';
  const category = newsCategories.some((c) => c.slug === wanted) && wanted ? wanted : undefined;
  const query = url.searchParams.get('q')?.trim().slice(0, 100) || undefined;

  const config = await appConfig();
  // A stock's page asks for news about that stock; the search for its name is what's left when there is none.
  const stock = (url.searchParams.get('stock') ?? '').toUpperCase();
  if (page === 1 && STOCK_SYMBOL.test(stock) && config?.features.outsideNews !== false) {
    const found = await getStockNews(stock);
    if (found.length) return json({ stories: found.map(appStory), hasMore: false }, { headers: appHeaders });
  }
  const feed = config?.features.outsideNews === false ? [] : await getFeedNews({ category, query });
  const { items, totalCount } = await mixedPage(
    (count) => locals.arabicdiraco.getNews({ category, query, page: 1, pageSize: count }),
    feed,
    page,
    PAGE_SIZE
  );
  let stories = items.map(appStory);
  // The story an administrator put on top opens the app; it is left out further down.
  const top = !category && !query ? config?.topStorySlug : null;
  if (top) {
    const article = await locals.arabicdiraco.getArticleBySlugOrId(top).catch(() => null);
    if (article) {
      const lead = appStory(article);
      stories = stories.filter((s) => s.id !== lead.id);
      if (page === 1) stories.unshift(lead);
    }
  }
  return json({ stories, hasMore: page * PAGE_SIZE < totalCount }, { headers: appHeaders });
};
