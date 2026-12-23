import type { PageServerLoad } from './$types';
import { isUpcoming, canManageMeetings } from '$lib/meetings/types';
import { listMeetings, meetingsManageable, syncLumaIfDue } from '$lib/server/meetings/store';

const after = <T>(ms: number, value: T) => new Promise<T>((r) => setTimeout(r, ms, value));

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
  // new Dubai events from Luma come in on their own; wait a little for them, never long
  await Promise.race([syncLumaIfDue(), after(3000, null)]);
  const all = await Promise.race([listMeetings().catch(() => null), after(7000, null)]);
  const now = Date.now();
  // A list that didn't come in time must not stay for the next visitors.
  if (!locals.user) setHeaders({ 'cache-control': all ? 'public, max-age=60' : 'no-store' });
  return {
    available: !!all,
    canManage: canManageMeetings(locals.user) && meetingsManageable(),
    upcoming: (all ?? []).filter((m) => isUpcoming(m, now)),
    past: (all ?? []).filter((m) => !isUpcoming(m, now)).reverse().slice(0, 12)
  };
};
