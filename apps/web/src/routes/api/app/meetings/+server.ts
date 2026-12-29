import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isUpcoming } from '$lib/meetings/types';
import { appHeaders } from '$lib/server/appFeed';
import { appMeeting } from '$lib/server/appPlaces';
import { listMeetings, syncLumaIfDue } from '$lib/server/meetings/store';

const after = <T>(ms: number, value: T) => new Promise<T>((r) => setTimeout(r, ms, value));

/** The meetings that are still to come, as on /meetings. */
export const GET: RequestHandler = async () => {
  await Promise.race([syncLumaIfDue(), after(3000, null)]);
  const all = await Promise.race([listMeetings().catch(() => null), after(7000, null)]);
  if (!all) return json({ error: 'The meetings are not available.' }, { status: 503, headers: { 'cache-control': 'no-store' } });
  return json({ meetings: all.filter((m) => isUpcoming(m)).map(appMeeting) }, { headers: appHeaders });
};
