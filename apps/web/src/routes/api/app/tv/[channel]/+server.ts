import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appHeaders } from '$lib/server/appFeed';
import { appChannel, appVideo } from '$lib/server/appPlaces';
import { newestVideos } from '$lib/server/watch';
import { channels } from '$lib/tv';

/** A channel with its newest videos. */
export const GET: RequestHandler = async ({ params }) => {
  const channel = channels.find((c) => c.slug === params.channel);
  if (!channel) return json({ error: 'Channel not found.' }, { status: 404 });
  const videos = await newestVideos(channel);
  // An answer without them is not kept for others.
  return json({ channel: appChannel(channel), videos: videos.map(appVideo) }, { headers: videos.length ? appHeaders : { 'cache-control': 'no-store' } });
};
