import type { PageServerLoad } from './$types';
import { listSims } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) return { sims: [] };
  const sims = await listSims({ userId: locals.user.id, userEmail: locals.user.email });
  return { sims };
};
