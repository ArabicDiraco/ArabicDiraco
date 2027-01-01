import type { PageServerLoad } from './$types';
import { listNews } from '$lib/server/homenetStore';
import { localizeNews } from '$lib/server/localize';

export const load: PageServerLoad = async ({ locals }) => {
  const articles = await listNews();
  return { articles: articles.map((n) => ({ ...localizeNews(n, locals.lang), body: '', ar: {} })) };
};
