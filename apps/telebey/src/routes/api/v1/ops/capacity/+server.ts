import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { capacityForecastReport } from '$lib/server/ops/capacity';

/** GET /api/v1/ops/capacity — Historical capacity tracking, 7d/30d growth forecasts & scaling recommendations. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'system:audit')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:metrics or system:audit permission.');
  }
  const report = await capacityForecastReport(true);
  return v1Ok(event, report, 200, { 'cache-control': 'private, no-store' });
};
