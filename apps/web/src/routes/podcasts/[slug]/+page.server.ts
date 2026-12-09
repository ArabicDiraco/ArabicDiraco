import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
  try {
    const podcast = await locals.arabicdiraco.getPodcastBySlugOrId(params.slug);
    if (!podcast) {
      throw error(404, { message: 'Podcast show not found', code: 'NOT_FOUND' } as any);
    }

    const page = parseInt(url.searchParams.get('page') || '1', 10);
    const episodesRes = await locals.arabicdiraco.getEpisodes(podcast.id, page, 25).catch(() => ({ items: [], totalCount: 0 }));

    return {
      podcast,
      episodes: episodesRes.items,
      totalCount: episodesRes.totalCount,
      currentPage: page
    };
  } catch (err: unknown) {
    if ((err as any)?.status === 404) throw err;
    throw error(404, { message: 'The requested podcast could not be found.', code: 'NOT_FOUND' } as any);
  }
};
