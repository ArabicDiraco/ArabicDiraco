import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appEpisode, appHeaders, appPodcast } from '$lib/server/appFeed';

export const GET: RequestHandler = async ({ locals, params }) => {
  const podcast = await locals.arabicdiraco.getPodcastBySlugOrId(params.slug).catch(() => null);
  if (!podcast) return json({ error: 'Podcast not found.' }, { status: 404 });
  const episodes = await locals.arabicdiraco.getEpisodes(podcast.id, 1, 50).catch(() => ({ items: [] }));
  return json({ podcast: appPodcast(podcast), episodes: episodes.items.map(appEpisode) }, { headers: appHeaders });
};
