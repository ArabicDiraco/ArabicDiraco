import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appHeaders } from '$lib/server/appFeed';
import { appMeeting } from '$lib/server/appPlaces';
import { getMeeting, inArea } from '$lib/server/meetings/store';

/** One meeting. Hidden ones and ones outside the area stay out, as on the website. */
export const GET: RequestHandler = async ({ params }) => {
  const meeting = /^[a-z0-9][a-z0-9-]{1,79}$/i.test(params.slug) ? await getMeeting(params.slug).catch(() => null) : null;
  if (!meeting || meeting.hidden || !inArea(meeting)) return json({ error: 'Meeting not found.' }, { status: 404 });
  return json({ meeting: appMeeting(meeting) }, { headers: appHeaders });
};
