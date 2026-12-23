import type { Actions, PageServerLoad } from './$types';
import { listAgents } from '$lib/server/homenetStore';
import { takeMessage } from '$lib/server/inbox';

export const load: PageServerLoad = async () => ({ agents: await listAgents() });

export const actions: Actions = {
  ask: (event) => takeMessage(event, 'homenet-question')
};
