import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { authenticatePartner, listPartnerOrders } from '$lib/server/global/partnerEngine';
import { applySubscriptionTransition, type SubscriptionAction } from '$lib/server/global/subscriptionEngine';

/** GET /api/v1/partner/subscriptions — Partner provisioned subscriptions & usage snapshot. */
export const GET: RequestHandler = async (event) => {
  const auth = await authenticatePartner(event, 'subscriptions:read');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const orders = await listPartnerOrders(auth.partner.id);
  const subscriptions = orders.map((o) => ({
    subscriptionId: o.id,
    externalRef: o.externalRef,
    planId: o.planId,
    market: o.market,
    iccid: o.iccid,
    activationCode: o.activationCode,
    status: o.status,
    usageMb: 0,
    createdAt: o.createdAt
  }));

  return v1Ok(event, { partnerId: auth.partner.id, count: subscriptions.length, subscriptions }, 200, {
    'cache-control': 'private, no-store'
  });
};

/** POST /api/v1/partner/subscriptions — Partner subscription lifecycle actions (activate, suspend, reactivate, cancel). */
export const POST: RequestHandler = async (event) => {
  const auth = await authenticatePartner(event, 'subscriptions:write');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const body = (await event.request.json().catch(() => ({}))) as {
    subscriptionId?: string;
    action?: SubscriptionAction;
    note?: string;
  };
  if (!body.subscriptionId || !body.action) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'subscriptionId and action are required.');
  }

  // Verify the subscription belongs to this partner
  const owned = (await listPartnerOrders(auth.partner.id)).find((o) => o.id === body.subscriptionId);
  if (!owned) {
    return v1Error(event, 404, 'SUBSCRIPTION_NOT_FOUND', 'Subscription does not belong to this partner.');
  }

  try {
    const result = await applySubscriptionTransition({
      subscriptionId: owned.id,
      ownerId: auth.partner.id,
      isAdmin: true,
      action: body.action,
      model: 'business',
      note: body.note,
      actor: `partner:${auth.partner.id}`
    });
    return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'SUBSCRIPTION_TRANSITION_ERROR', err instanceof Error ? err.message : 'Transition failed.');
  }
};
