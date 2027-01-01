import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { authenticateTenantApiKey } from '$lib/server/enterprise/tenantCore';
import { isMarketplaceEnabled } from '$lib/server/marketplace/exchangeCore';
import {
  MARKETPLACE_AI_AGENTS,
  runMarketplaceAiAgent,
  type MarketplaceAiAgentId
} from '$lib/server/marketplace/marketplaceAiAgents';

/** GET /api/v1/marketplace/ai — Lists all 9 specialized Wholesale Exchange AI Intelligence agents. */
export const GET: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  return v1Ok(event, { count: MARKETPLACE_AI_AGENTS.length, agents: MARKETPLACE_AI_AGENTS }, 200, { 'cache-control': 'public, max-age=60' });
};

/** POST /api/v1/marketplace/ai — Runs a Marketplace AI agent with explicit dataSources, confidence & human approval guard. */
export const POST: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const auth = event.request.headers.get('authorization') ?? '';
  const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  const buyerCtx = await authenticateTenantApiKey(token);
  const isAdmin = canLocals(event.locals, 'ai:command') || canLocals(event.locals, 'system:metrics');

  if (!buyerCtx && !isAdmin) return v1Error(event, 403, 'FORBIDDEN', 'Requires Buyer API key or authorized Admin.');

  const body = (await event.request.json().catch(() => ({}))) as {
    agentId?: MarketplaceAiAgentId;
    prompt?: string;
    country?: string;
  };
  if (!body.agentId || !body.prompt?.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'agentId and prompt are required.');
  }

  try {
    const result = await runMarketplaceAiAgent({
      agentId: body.agentId,
      prompt: body.prompt,
      country: body.country,
      actor: buyerCtx ? `buyer:${buyerCtx.tenantId}` : event.locals.admin?.name || 'admin'
    });
    return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Marketplace AI error.';
    const status = msg.includes('AI_PRIVILEGE_ESCALATION_BLOCKED') ? 403 : 400;
    return v1Error(event, status, status === 403 ? 'AI_PRIVILEGE_ESCALATION_BLOCKED' : 'MARKETPLACE_AI_ERROR', msg);
  }
};
