import type { PageServerLoad } from './$types';
import { publicPlans } from '$lib/server/publicPlans';

export const load: PageServerLoad = async () => ({ plans: await publicPlans() });
