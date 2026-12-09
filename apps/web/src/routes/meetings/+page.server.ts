import type { PageServerLoad } from './$types';
import { isUpcoming, canManageMeetings } from '$lib/meetings/types';
import { listMeetings, meetingsAvailable, syncCalendarIfDue } from '$lib/server/meetings/store';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
  await syncCalendarIfDue();
  const all = await listMeetings().catch(() => []);
  const now = Date.now();
  if (!locals.user) setHeaders({ 'cache-control': 'public, max-age=60' });
  return {
    available: meetingsAvailable(),
    canManage: canManageMeetings(locals.user),
    upcoming: all.filter((m) => isUpcoming(m, now)),
    past: all.filter((m) => !isUpcoming(m, now)).reverse().slice(0, 12)
  };
};
