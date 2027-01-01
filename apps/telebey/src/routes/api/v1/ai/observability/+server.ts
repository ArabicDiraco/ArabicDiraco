import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { MODEL_ROUTES, selectModelRoute } from '$lib/server/ai/modelRouter';
import { getAiObservabilitySummary } from '$lib/server/ai/observability';
import { canLocals } from '$lib/server/core/rbac';

/** GET /api/v1/ai/observability — Langfuse-compatible AI traces, token/cost/latency metrics, approval rates & model router telemetry. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'ai:agents_read') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires ai:agents_read permission.');
  }
  const observability = await getAiObservabilitySummary();
  const sensitiveRouteCheck = selectModelRoute({
    tier: 'reasoning',
    containsSensitiveData: true,
    preferredModelId: 'external-unapproved-demo'
  });

  return v1Ok(
    event,
    {
      observability,
      modelRouting: {
        routes: MODEL_ROUTES,
        sensitiveDataGuardVerification: sensitiveRouteCheck
      }
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};
