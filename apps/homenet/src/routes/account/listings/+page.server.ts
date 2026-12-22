import type { PageServerLoad } from './$types';
import { listProperties } from '$lib/server/homenetStore';
import { requireProfile } from '$lib/server/session';

export const load: PageServerLoad = async ({ locals }) => {
  const profile = await requireProfile(locals);
  return { listings: await listProperties({ ownerId: profile.id, includeAllStatuses: true }) };
};
