import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { buildGlobalNetworkMap } from '$lib/server/netintel/telemetryAndScoring';
import type { NetworkTech } from '$lib/server/telecom/mvnoEngine';

/** GET /api/v1/netintel/map — Interactive Global Network Map dataset with filters & commercial-coverage disclaimer. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'providers:read')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC/Admin permission.');
  }
  const data = await buildGlobalNetworkMap({
    country: event.url.searchParams.get('country'),
    provider: event.url.searchParams.get('provider'),
    technology: (event.url.searchParams.get('technology') || null) as NetworkTech | null,
    status: event.url.searchParams.get('status'),
    severity: event.url.searchParams.get('severity')
  });
  return v1Ok(event, data, 200, { 'cache-control': 'private, no-store' });
};
