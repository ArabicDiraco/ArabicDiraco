import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
  try {
    const [podcast, episode] = await Promise.all([
      locals.arabicdiraco.getPodcastBySlugOrId(params.slug),
      locals.arabicdiraco.getEpisodeBySlugOrId(params.episodeSlug)
    ]);

    if (!episode) {
      throw error(404, { message: 'Episode not found', code: 'NOT_FOUND' } as any);
    }

    const comments = await locals.arabicdiraco.getComments(episode.id, 'PodcastEpisode').catch(() => []);

    return {
      podcast,
      episode,
      comments
    };
  } catch (err: unknown) {
    if ((err as any)?.status === 404) throw err;
    throw error(404, { message: 'The requested podcast episode could not be found.', code: 'NOT_FOUND' } as any);
  }
};
