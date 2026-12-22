import type { PageServerLoad } from './$types';
import { getAgents } from '$lib/server/homenetApi';
import { localizeAgent } from '$lib/server/localize';

export const load: PageServerLoad = async ({ fetch, locals }) => {
  const agents = await getAgents(fetch);
  return { agents: agents.map((a) => localizeAgent(a, locals.lang)) };
};
