import { error } from '@sveltejs/kit';
import { newestVideos } from '$lib/server/watch';
import { channels } from '$lib/tv';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, setHeaders }) => {
  const channel = params.channel ? channels.find((c) => c.slug === params.channel) : channels[0];
  if (!channel) error(404, 'We don’t have this channel.');
  const videos = await newestVideos(channel);
  // A page without them is not kept for other visitors.
  if (!videos.length) setHeaders({ 'cache-control': 'private, no-store' });
  return { channel, videos };
};
