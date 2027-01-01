import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { runAiNetworkIntelligence, type NetworkIntelFocus } from '$lib/server/telecom/aiNetworkIntel';

/** POST /api/v1/telecom/ai-intel — AI Telecom Operations Intelligence (Read-only, zero credential/network mutation). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'providers:read')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC / admin permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as { focus?: NetworkIntelFocus };
  const report = await runAiNetworkIntelligence({
    focus: body.focus ?? 'network_health',
    actor: event.locals.admin?.name || event.locals.admin?.id || 'admin'
  });

  return v1Ok(event, report, 200, { 'cache-control': 'private, no-store' });
};
