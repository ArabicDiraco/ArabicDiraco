import type { RequestHandler } from './$types';
import { v1Ok } from '$lib/server/apiV1';
import { resolveEnterpriseCaller } from '$lib/server/enterprise/routeAuth';
import { getEnterpriseDashboardSnapshot } from '$lib/server/enterprise/whiteLabelCatalogAndBilling';

/** GET /api/v1/enterprise/dashboard — Full 16-section Enterprise Partner Dashboard strictly isolated to one tenant. */
export const GET: RequestHandler = async (event) => {
  const { caller, error } = await resolveEnterpriseCaller(event, event.url.searchParams.get('tenantId'));
  if (error || !caller) return error!;
  const snapshot = await getEnterpriseDashboardSnapshot(caller.tenantId);
  return v1Ok(event, snapshot, 200, { 'cache-control': 'private, no-store' });
};
