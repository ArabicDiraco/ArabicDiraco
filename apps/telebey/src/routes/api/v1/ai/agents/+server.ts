import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { MODEL_ROUTES, type ModelComplexityTier } from '$lib/server/ai/modelRouter';
import {
  listCompanyAgents,
  setCompanyAgentConfig,
  type CompanyAgentId
} from '$lib/server/ai/orchestrator';
import { canLocals } from '$lib/server/core/rbac';

/** GET /api/v1/ai/agents — Lists all 10 registered Telebey company AI agents and approved model routes. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'ai:agents_read') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires ai:agents_read permission.');
  }
  const agents = await listCompanyAgents();
  return v1Ok(
    event,
    {
      totalAgents: agents.length,
      enabledAgents: agents.filter((a) => a.enabled).length,
      agents,
      modelRoutes: MODEL_ROUTES
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};

/** POST /api/v1/ai/agents — Admin live activate/deactivate or model tier update for a registered AI agent. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:config permission to configure AI agents.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    agentId?: CompanyAgentId;
    enabled?: boolean;
    modelTier?: ModelComplexityTier;
  };
  if (!body.agentId) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'agentId is required.');
  }
  try {
    const agent = await setCompanyAgentConfig({
      agentId: body.agentId,
      enabled: body.enabled,
      modelTier: body.modelTier,
      actor: event.locals.admin?.name || event.locals.admin?.id || 'admin'
    });
    return v1Ok(event, { agent }, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 404, 'AGENT_NOT_FOUND', err instanceof Error ? err.message : 'Agent not found.');
  }
};
