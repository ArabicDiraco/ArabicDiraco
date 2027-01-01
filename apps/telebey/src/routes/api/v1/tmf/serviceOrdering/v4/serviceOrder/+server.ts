import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { canLocals } from '$lib/server/core/rbac';
import { authenticatePartner } from '$lib/server/global/partnerEngine';
import { listSimLifecycles, provisionSimLifecycle, transitionSimLifecycle } from '$lib/server/telecom/simLifecycle';
import { toTmf641ServiceOrder } from '$lib/server/telecom/tmfTelecomAdapters';

/** TM Forum TMF641 Service Ordering + TMF640 Service Activation v4 Adapter. */
export const GET: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'telecom:provision') || canLocals(event.locals, 'customers:read_all');
  if (!isAdmin) {
    const auth = await authenticatePartner(event, 'subscriptions:read');
    if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);
  }
  const items = await listSimLifecycles(50);
  const baseUrl = siteUrl();
  const orders = items.map((rec) => toTmf641ServiceOrder(rec, 'add', baseUrl));
  return v1Ok(event, { standard: 'TMF641_ServiceOrder_v4', count: orders.length, serviceOrder: orders }, 200, {
    'cache-control': 'private, no-store'
  });
};

export const POST: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'telecom:provision') || canLocals(event.locals, 'system:config');
  let actor = event.locals.admin?.name || event.locals.admin?.id || 'operator';
  if (!isAdmin) {
    const auth = await authenticatePartner(event, 'subscriptions:write');
    if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);
    actor = `partner:${auth.partner.id}`;
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'add' | 'activate' | 'suspend' | 'delete';
    simKind?: 'physical' | 'esim';
    iccid?: string;
    eid?: string;
    providerId?: string;
    countryCode?: string;
  };
  if (!body.iccid) return v1Error(event, 400, 'VALIDATION_ERROR', 'iccid is required.');

  try {
    const action = body.action ?? 'add';
    const rec =
      action === 'add'
        ? await provisionSimLifecycle({
            simKind: body.simKind ?? 'esim',
            iccid: body.iccid,
            eid: body.eid,
            providerId: body.providerId ?? 'mock',
            countryCode: body.countryCode ?? 'SA',
            actor
          })
        : await transitionSimLifecycle({ iccid: body.iccid, action, actor });

    return v1Ok(
      event,
      {
        standard: 'TMF641_ServiceOrder_v4',
        tmf640Supported: true,
        serviceOrder: toTmf641ServiceOrder(rec, action, siteUrl())
      },
      action === 'add' ? 201 : 200,
      { 'cache-control': 'private, no-store' }
    );
  } catch (err) {
    return v1Error(event, 400, 'TMF641_ORDER_ERROR', err instanceof Error ? err.message : 'Service order failed.');
  }
};
