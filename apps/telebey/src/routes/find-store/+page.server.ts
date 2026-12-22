import type { PageServerLoad } from './$types';
import { listStores } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async () => {
  const stores = await listStores(false);
  return { stores };
};
