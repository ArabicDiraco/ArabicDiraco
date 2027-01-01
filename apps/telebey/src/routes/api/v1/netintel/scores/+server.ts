import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { computeProviderQualityScores } from '$lib/server/netintel/telemetryAndScoring';

/** GET /api/v1/netintel/scores — Auditable provider quality scores computed strictly from stored telemetry & incidents. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'providers:read')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC/Admin permission.');
  }
  const country = event.url.searchParams.get('country');
  const data = await computeProviderQualityScores(country);
  return v1Ok(event, data, 200, { 'cache-control': 'private, no-store' });
};
