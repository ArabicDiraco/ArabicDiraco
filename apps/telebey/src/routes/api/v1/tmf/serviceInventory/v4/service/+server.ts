import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { canLocals } from '$lib/server/core/rbac';
import { authenticatePartner } from '$lib/server/global/partnerEngine';
import { listSimLifecycles } from '$lib/server/telecom/simLifecycle';
import { toTmf638Service } from '$lib/server/telecom/tmfTelecomAdapters';

/** TM Forum TMF638 Service Inventory Management v4 Adapter. */
export const GET: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'telecom:provision') || canLocals(event.locals, 'customers:read_all');
  if (!isAdmin) {
    const auth = await authenticatePartner(event, 'subscriptions:read');
    if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);
  }
  const iccid = event.url.searchParams.get('iccid');
  const list = (await listSimLifecycles(100)).filter((item) => !iccid || item.iccid === iccid);
  const baseUrl = siteUrl();
  const services = list.map((rec) => toTmf638Service(rec, baseUrl));
  return v1Ok(event, { standard: 'TMF638_ServiceInventory_v4', count: services.length, service: services }, 200, {
    'cache-control': 'private, no-store'
  });
};
