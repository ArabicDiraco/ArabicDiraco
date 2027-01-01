import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { translate } from '$lib/i18n';
import { getNewsByIdOrSlug, listNews } from '$lib/server/homenetStore';
import { localizeNews } from '$lib/server/localize';

export const load: PageServerLoad = async ({ locals, params }) => {
  const item = await getNewsByIdOrSlug(params.slug);
  if (!item) error(404, translate(locals.lang, 'Article not found'));
  const others = (await listNews()).filter((n) => n.id !== item.id).slice(0, 3);
  return {
    article: localizeNews(item, locals.lang),
    others: others.map((n) => {
      const { id, slug, title, category, imageUrl } = localizeNews(n, locals.lang);
      return { id, slug, title, category, imageUrl };
    })
  };
};
