import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
  try {
    const article = await locals.arabicdiraco.getArticleBySlugOrId(params.slug);
    if (!article) {
      throw error(404, { message: 'Article not found', code: 'NOT_FOUND' } as any);
    }

    const [comments, relatedRes] = await Promise.all([
      locals.arabicdiraco.getComments(article.id, 'Article').catch(() => []),
      locals.arabicdiraco.getNews({ category: article.category?.slug, pageSize: 4 }).catch(() => ({ items: [] }))
    ]);

    const relatedArticles = (relatedRes.items || []).filter(a => a.id !== article.id).slice(0, 3);

    return {
      article,
      comments,
      relatedArticles
    };
  } catch (err: unknown) {
    if ((err as any)?.status === 404) throw err;
    throw error(404, { message: 'The requested article could not be found.', code: 'NOT_FOUND' } as any);
  }
};
