import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listAgents, listProperties } from '$lib/server/homenetStore';
import { translate } from '$lib/i18n';
import { localizeAgent, localizeProperty } from '$lib/server/localize';

export const load: PageServerLoad = async ({ params, locals }) => {
  const [agents, all] = await Promise.all([listAgents(), listProperties({ status: 'active' })]);
  const agent = agents.find((a) => a.id === params.id);
  if (!agent) throw error(404, translate(locals.lang, 'Advisor not found'));
  const listings = all.filter((p) => p.agentId === agent.id);
  return {
    agent: localizeAgent(agent, locals.lang),
    listings: listings.map((p) => localizeProperty(p, locals.lang))
  };
};
