import type { PageServerLoad } from './$types';
import { getUserProfile } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) return { profile: null };
  const profile = await getUserProfile(locals.user);
  return { profile };
};
