import { error } from '@sveltejs/kit';
import type { PodcastEpisode } from '@arabicdiraco/sdk';
import type { PageServerLoad } from './$types';
import { getContentSocial } from '$lib/server/socialStore';

export const load: PageServerLoad = async ({ locals, params }) => {
  try {
    const [podcast, episode] = await Promise.all([
      locals.arabicdiraco.getPodcastBySlugOrId(params.slug),
      locals.arabicdiraco.getPodcastEpisode(params.slug, params.episodeSlug)
    ]);

    if (!episode) {
      throw error(404, { message: 'Episode not found', code: 'NOT_FOUND' } as any);
    }

    const [comments, more, social] = await Promise.all([
      locals.arabicdiraco.getComments(episode.id, 'PodcastEpisode').catch(() => []),
      locals.arabicdiraco
        .getEpisodes(podcast.id, 1, 8)
        .then((r) => r.items.filter((e) => e.id !== episode.id).slice(0, 5))
        .catch(() => [] as PodcastEpisode[]),
      getContentSocial('PodcastEpisode', episode.id, locals.user?.id).catch(() => ({
        likeCount: 0,
        isLiked: false,
        isSaved: false,
        shareCount: 0
      }))
    ]);

    return {
      podcast,
      episode,
      comments,
      more,
      social
    };
  } catch (err: unknown) {
    if ((err as any)?.status === 404) throw err;
    throw error(404, { message: 'The requested podcast episode could not be found.', code: 'NOT_FOUND' } as any);
  }
};
