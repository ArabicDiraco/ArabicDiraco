import type { LayoutServerLoad } from './$types';
import { listAdvisedFor } from '$lib/server/homenetStore';
import { requireProfile } from '$lib/server/session';

export const load: LayoutServerLoad = async ({ locals }) => {
  const profile = await requireProfile(locals);
  const advised = profile.agent?.verified ? await listAdvisedFor(profile.id) : [];
  // Homes that chose this advisor and still have no permit number.
  return { profile, toPermit: advised.filter((p) => p.status === 'active' && !p.permitNo).length };
};
