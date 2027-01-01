import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { canLocals } from '$lib/server/core/rbac';
import { authenticatePartner } from '$lib/server/global/partnerEngine';
import { toTmf677UsageConsumptionReport } from '$lib/server/telecom/tmfTelecomAdapters';
import { getSubscriptionUsageBalance } from '$lib/server/telecom/usageEngine';

/** TM Forum TMF677 Usage Consumption Management v4 Adapter. */
export const GET: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'system:metrics') || canLocals(event.locals, 'customers:read_all');
  if (!isAdmin) {
    const auth = await authenticatePartner(event, 'usage:read');
    if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);
  }
  const subscriptionId = event.url.searchParams.get('subscriptionId');
  if (!subscriptionId) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'subscriptionId query parameter is required.');
  }
  const balance = await getSubscriptionUsageBalance(subscriptionId);
  const report = toTmf677UsageConsumptionReport(balance, siteUrl());
  return v1Ok(event, { standard: 'TMF677_UsageConsumption_v4', usageConsumptionReport: report }, 200, {
    'cache-control': 'private, no-store'
  });
};
