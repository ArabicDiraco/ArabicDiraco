import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { controlCenterSnapshot, generateDailyHealthReport } from '$lib/server/ops/controlCenter';

/**
 * GET /api/v1/ops — Autonomous Infrastructure Control Center & Unified Health Dashboard.
 * Supports `?report=daily` for the daily infrastructure health report and `?probe=1` for live provider health check.
 */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'system:audit')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:metrics or system:audit permission.');
  }

  if (event.url.searchParams.get('report') === 'daily') {
    const report = await generateDailyHealthReport();
    return v1Ok(event, report, 200, { 'cache-control': 'private, no-store' });
  }

  const probeProvider = event.url.searchParams.get('probe') === '1';
  const snapshot = await controlCenterSnapshot({ probeProvider });
  return v1Ok(event, snapshot, 200, { 'cache-control': 'private, no-store' });
};
