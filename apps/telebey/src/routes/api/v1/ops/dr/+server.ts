import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { disasterRecoveryStatus } from '$lib/server/ops/drMonitor';

/** GET /api/v1/ops/dr — Disaster Recovery & Backup Integrity Monitor. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:audit') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:audit or system:metrics permission.');
  }
  const status = await disasterRecoveryStatus();
  return v1Ok(event, status, 200, { 'cache-control': 'private, no-store' });
};
