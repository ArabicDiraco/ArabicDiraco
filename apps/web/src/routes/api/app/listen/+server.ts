import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appHeaders, appPodcast, appStation } from '$lib/server/appFeed';

export const GET: RequestHandler = async ({ locals }) => {
  const [stations, podcasts] = await Promise.all([
    locals.arabicdiraco.getRadioStations().catch(() => []),
    locals.arabicdiraco.getPodcasts({ pageSize: 50 }).catch(() => ({ items: [] }))
  ]);
  return json({ stations: stations.map(appStation), podcasts: podcasts.items.map(appPodcast) }, { headers: appHeaders });
};
