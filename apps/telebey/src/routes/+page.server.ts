import type { PageServerLoad } from './$types';
import { listCountries } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async () => {
  const countries = await listCountries(false);
  return { countries };
};
