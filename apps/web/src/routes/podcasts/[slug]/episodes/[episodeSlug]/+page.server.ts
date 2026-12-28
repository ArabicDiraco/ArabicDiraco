import { error } from '@sveltejs/kit';
import type { SiteEpisode, SitePodcast } from '$lib/listen';
import { getContentSocial } from '$lib/server/socialStore';
import type { PageServerLoad } from './$types';

const NOTHING = { likeCount: 0, isLiked: false, isSaved: false, shareCount: 0 };

export const load: PageServerLoad = async ({ locals, params }) => {
  const [podcast, episode] = await Promise.all([
    locals.arabicdiraco.getPodcastBySlugOrId(params.slug).catch(() => null) as Promise<SitePodcast | null>,
    locals.arabicdiraco.getPodcastEpisode(params.slug, params.episodeSlug).catch(() => null) as Promise<SiteEpisode | null>
  ]);
  if (!podcast || !episode) error(404, podcast ? 'This episode isn’t on our website any more. The show has newer ones.' : 'We don’t have this podcast.');

  const [comments, all, social] = await Promise.all([
    podcast.outside ? [] : locals.arabicdiraco.getComments(episode.id, 'PodcastEpisode').catch(() => []),
    locals.arabicdiraco.getEpisodes(podcast.id, 1, 60).then((r) => r.items as SiteEpisode[]).catch(() => [] as SiteEpisode[]),
    getContentSocial('PodcastEpisode', episode.id, locals.user?.id).catch(() => NOTHING)
  ]);

  // The ones that came out before this one; for the last ones the newest of the show.
  const here = all.findIndex((e) => e.id === episode.id);
  const older = here < 0 ? [] : all.slice(here + 1, here + 6);
  const more = older.length ? older : all.filter((e) => e.id !== episode.id).slice(0, 5);
  return { podcast, episode, comments, more, social };
};
