import type { PageServerLoad } from './$types';
import { listPlans } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async () => {
  const plans = await listPlans(false);
  return { plans };
};
