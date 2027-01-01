import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { telecomNocSnapshot } from '$lib/server/telecom/nocEngine';

/** GET /api/v1/telecom/noc — Telecom Network Operations Center (NOC) dashboard & carrier diagnostics. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:metrics') && !canLocals(event.locals, 'providers:read')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires NOC / telecom operator / admin permission.');
  }
  const probe = event.url.searchParams.get('probe') === '1';
  const snapshot = await telecomNocSnapshot(probe);
  return v1Ok(event, snapshot, 200, { 'cache-control': 'private, no-store' });
};
