import type { PageServerLoad } from './$types';
import { listProfiles } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async () => {
  const profiles = await listProfiles();
  return { profiles };
};
