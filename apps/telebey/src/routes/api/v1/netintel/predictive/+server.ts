import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  buildRoamingIntelligence,
  runPredictiveNetworkMonitor
} from '$lib/server/netintel/telemetryAndScoring';

/** GET /api/v1/netintel/predictive — Verified Roaming Intelligence + Predictive Monitoring (confirmed vs anomaly vs forecast vs AI recommendation). */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'providers:read')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC/Admin permission.');
  }
  const [roaming, predictive] = await Promise.all([buildRoamingIntelligence(), runPredictiveNetworkMonitor()]);
  return v1Ok(event, { roaming, predictive }, 200, { 'cache-control': 'private, no-store' });
};
