import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { canLocals } from '$lib/server/core/rbac';
import { authenticatePartner } from '$lib/server/global/partnerEngine';
import { toTmf635Usage } from '$lib/server/telecom/tmfTelecomAdapters';
import { listUsageEvents } from '$lib/server/telecom/usageEngine';

/** TM Forum TMF635 Usage Management v4 Adapter. */
export const GET: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'system:metrics') || canLocals(event.locals, 'customers:read_all');
  if (!isAdmin) {
    const auth = await authenticatePartner(event, 'usage:read');
    if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);
  }
  const subscriptionId = event.url.searchParams.get('subscriptionId');
  const events = await listUsageEvents({ subscriptionId, limit: 100 });
  const baseUrl = siteUrl();
  const mapped = events.map((e) => toTmf635Usage(e, baseUrl));
  return v1Ok(event, { standard: 'TMF635_UsageManagement_v4', count: mapped.length, usage: mapped }, 200, {
    'cache-control': 'private, no-store'
  });
};
