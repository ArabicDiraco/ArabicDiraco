import { error, isHttpError, isRedirect, redirect } from '@sveltejs/kit';
import type { SiteEpisode, SitePodcast } from '$lib/listen';
import { episodePath, looksLikeId } from '$lib/podcasts/episodeLinks';
import type { PageServerLoad } from './$types';

const PAGE = 25;

export const load: PageServerLoad = async ({ locals, params, url }) => {
  try {
    const podcast = await locals.arabicdiraco.getPodcastBySlugOrId(params.slug).catch(() => null);
    if (!podcast) {
      // Home, saved and profile lists link episodes by id under /podcasts/{id}: send those to the episode's page.
      if (looksLikeId(params.slug)) {
        const episode = await locals.arabicdiraco.getEpisodeBySlugOrId(params.slug, { trackPlay: false }).catch(() => null);
        if (episode?.podcastId) throw redirect(301, episodePath(episode));
      }
      error(404, 'We don’t have this podcast.');
    }

    const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
    const episodes = await locals.arabicdiraco.getEpisodes(podcast.id, page, PAGE).catch(() => ({ items: [], totalCount: 0 }));

    return {
      podcast: podcast as SitePodcast,
      episodes: episodes.items as SiteEpisode[],
      page,
      pages: Math.ceil(episodes.totalCount / PAGE)
    };
  } catch (err: unknown) {
    if (isRedirect(err) || isHttpError(err)) throw err;
    error(404, 'We don’t have this podcast.');
  }
};
