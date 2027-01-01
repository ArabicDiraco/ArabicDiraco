import type { PageServerLoad } from './$types';
import { listAgents } from '$lib/server/homenetStore';
import { localizeAgent } from '$lib/server/localize';

export const load: PageServerLoad = async ({ locals }) => {
  const agents = await listAgents();
  return { agents: agents.map((a) => localizeAgent(a, locals.lang)) };
};
