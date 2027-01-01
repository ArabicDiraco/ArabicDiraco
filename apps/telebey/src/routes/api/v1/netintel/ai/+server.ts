import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  NETWORK_AI_AGENTS,
  runNetworkAiAgent,
  type NetworkAiAgentId
} from '$lib/server/netintel/networkAiControl';

/** GET /api/v1/netintel/ai — Lists all 9 AI Network Control agents and 4-Level approval governance. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'ai:agents_read') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC/AI permission.');
  }
  return v1Ok(
    event,
    {
      count: NETWORK_AI_AGENTS.length,
      approvalLevels: ['LEVEL_1_READ_ONLY', 'LEVEL_2_RECOMMENDATION', 'LEVEL_3_APPROVED_EXECUTION', 'LEVEL_4_RESTRICTED'],
      agents: NETWORK_AI_AGENTS
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};

/** POST /api/v1/netintel/ai — Executes a Network AI Control agent with supporting measurements & Level 4 human approval gate. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'ai:command') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires ai:command or system:metrics permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    agentId?: NetworkAiAgentId;
    prompt?: string;
    country?: string;
  };
  if (!body.agentId || !body.prompt?.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'agentId and prompt are required.');
  }

  try {
    const result = await runNetworkAiAgent({
      agentId: body.agentId,
      prompt: body.prompt,
      country: body.country,
      actor: event.locals.admin?.name || event.locals.admin?.id || 'noc_admin'
    });
    return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network AI error.';
    const status = msg.includes('AI_PRIVILEGE_ESCALATION_BLOCKED') ? 403 : 400;
    return v1Error(event, status, status === 403 ? 'AI_PRIVILEGE_ESCALATION_BLOCKED' : 'NETINTEL_AI_ERROR', msg);
  }
};
