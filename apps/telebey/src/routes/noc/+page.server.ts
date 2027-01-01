import type { PageServerLoad } from './$types';
import { canLocals } from '$lib/server/core/rbac';
import { NETWORK_AI_AGENTS } from '$lib/server/netintel/networkAiControl';
import { listNetworkIncidents } from '$lib/server/netintel/networkIncidents';
import {
  buildGlobalNetworkMap,
  buildRoamingIntelligence,
  runPredictiveNetworkMonitor
} from '$lib/server/netintel/telemetryAndScoring';

export const load: PageServerLoad = async ({ locals }) => {
  const authorized = canLocals(locals, 'system:metrics') || canLocals(locals, 'providers:read');
  if (!authorized) {
    return {
      authorized: false,
      map: null,
      incidents: [],
      roaming: null,
      predictive: null,
      aiAgents: NETWORK_AI_AGENTS
    };
  }

  const [map, incidents, roaming, predictive] = await Promise.all([
    buildGlobalNetworkMap(),
    listNetworkIncidents(25),
    buildRoamingIntelligence(),
    runPredictiveNetworkMonitor()
  ]);

  return {
    authorized: true,
    map,
    incidents,
    roaming,
    predictive,
    aiAgents: NETWORK_AI_AGENTS
  };
};
