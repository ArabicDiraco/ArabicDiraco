import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appHeaders } from '$lib/server/appFeed';
import { appChannel } from '$lib/server/appPlaces';
import { channels } from '$lib/tv';

export const GET: RequestHandler = () => json({ channels: channels.map(appChannel) }, { headers: appHeaders });
