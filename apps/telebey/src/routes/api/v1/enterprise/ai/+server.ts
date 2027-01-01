import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import {
  ENTERPRISE_AI_AGENTS,
  runEnterpriseAiAgent,
  type EnterpriseAiAgentId
} from '$lib/server/enterprise/enterpriseAiAgents';
import { resolveEnterpriseCaller } from '$lib/server/enterprise/routeAuth';

/** GET /api/v1/enterprise/ai — Lists all 9 specialized Enterprise White-Label AI agents. */
export const GET: RequestHandler = async (event) => {
  const { caller, error } = await resolveEnterpriseCaller(event, event.url.searchParams.get('tenantId'));
  if (error || !caller) return error!;
  return v1Ok(event, { tenantId: caller.tenantId, count: ENTERPRISE_AI_AGENTS.length, agents: ENTERPRISE_AI_AGENTS }, 200, {
    'cache-control': 'private, no-store'
  });
};

/** POST /api/v1/enterprise/ai — Runs one of the 9 tenant-isolated Enterprise AI agents with human approval guard. */
export const POST: RequestHandler = async (event) => {
  const body = (await event.request.json().catch(() => ({}))) as {
    tenantId?: string;
    agentId?: EnterpriseAiAgentId;
    prompt?: string;
  };
  const { caller, error } = await resolveEnterpriseCaller(event, body.tenantId);
  if (error || !caller) return error!;

  if (!body.agentId || !body.prompt?.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'agentId and prompt are required.');
  }

  try {
    const result = await runEnterpriseAiAgent({
      tenantId: caller.tenantId,
      agentId: body.agentId,
      prompt: body.prompt,
      actor: caller.actor
    });
    return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Enterprise AI failed.';
    const status = msg.includes('AI_PRIVILEGE_ESCALATION_BLOCKED') ? 403 : 400;
    return v1Error(event, status, status === 403 ? 'AI_PRIVILEGE_ESCALATION_BLOCKED' : 'ENTERPRISE_AI_ERROR', msg);
  }
};
