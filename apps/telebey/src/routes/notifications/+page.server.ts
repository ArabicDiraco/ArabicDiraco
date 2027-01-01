import type { PageServerLoad } from './$types';
import { listNotices, readNotices } from '$lib/server/notices';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) return { notices: [] };
  const notices = await listNotices(locals.user);
  // Seen now. The page still marks the ones that were new.
  if (notices.some((n) => !n.read)) await readNotices(locals.user);
  return { notices };
};
