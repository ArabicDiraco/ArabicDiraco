import type { PageServerLoad } from './$types';
import { apiFor, guard } from '$lib/server/load';
import type { Membership } from '$lib/types';

export const load: PageServerLoad = async (event) => {
  const memberships = await guard(event, apiFor(event).get<Membership[]>('/api/v1/banking/customers'));
  return { memberships };
};
