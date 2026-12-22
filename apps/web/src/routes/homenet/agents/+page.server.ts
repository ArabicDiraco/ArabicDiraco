import type { PageServerLoad } from './$types';
import { listAgents } from '$lib/server/homenetStore';

export const load: PageServerLoad = async () => {
  const agents = await listAgents();
  return { agents };
};
