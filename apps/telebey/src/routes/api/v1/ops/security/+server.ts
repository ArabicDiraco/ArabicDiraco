import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { securityOperationsSnapshot } from '$lib/server/ops/secOps';

/** GET /api/v1/ops/security — Automated Security Operations (SecOps) posture & tamper-evident log status. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:audit') && !canLocals(event.locals, 'system:metrics')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:audit or system:metrics permission.');
  }
  const snap = await securityOperationsSnapshot();
  return v1Ok(event, snap, 200, { 'cache-control': 'private, no-store' });
};
