import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listAgents, listProperties } from '$lib/server/homenetStore';

export const load: PageServerLoad = async ({ params }) => {
  const [agents, all] = await Promise.all([listAgents(), listProperties({ status: 'active' })]);
  const agent = agents.find((a) => a.id === params.id);
  if (!agent) throw error(404, 'Advisor not found');
  const listings = all.filter((p) => p.agentId === agent.id);
  return { agent, listings };
};
