import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import {
  authenticatePartner,
  createPartnerOrder,
  listPartnerOrders,
  partnerPricingTier
} from '$lib/server/global/partnerEngine';
import { calculatePlanPrice } from '$lib/server/global/pricingEngine';
import { publishRealtimeEvent } from '$lib/server/global/realtimeBus';
import { checkIdempotency, storeIdempotency, validateIdempotencyKey } from '$lib/server/idempotency';
import { listPlans } from '$lib/server/telebeyStore';

/** GET /api/v1/partner/orders — Partner order & billing history. */
export const GET: RequestHandler = async (event) => {
  const auth = await authenticatePartner(event, 'billing:read');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const orders = await listPartnerOrders(auth.partner.id);
  const totalSpendMinor = orders.reduce((acc, o) => acc + o.totalMinor, 0);
  return v1Ok(event, { partnerId: auth.partner.id, count: orders.length, totalSpendMinor, orders }, 200, {
    'cache-control': 'private, no-store'
  });
};

/** POST /api/v1/partner/orders — Idempotent partner eSIM provisioning order using centralized reseller pricing. */
export const POST: RequestHandler = async (event) => {
  const auth = await authenticatePartner(event, 'orders:write');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  let idemKey: string | null = null;
  try {
    idemKey = validateIdempotencyKey(event.request.headers.get('idempotency-key'));
  } catch (err) {
    return v1Error(event, 400, 'INVALID_IDEMPOTENCY_KEY', err instanceof Error ? err.message : 'Invalid Idempotency-Key.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    planId?: string;
    market?: string;
    quantity?: number;
    externalRef?: string;
  };
  if (!body.planId) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'planId is required.');
  }

  let requestHash = '';
  if (idemKey) {
    const lookup = await checkIdempotency('v1:partner:orders', auth.partner.id, idemKey, body);
    if (lookup.hit) {
      if (lookup.conflict) {
        return v1Error(event, 409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key reused with a different payload.');
      }
      return v1Ok(event, lookup.body, lookup.statusCode, {
        'cache-control': 'private, no-store',
        'x-idempotent-replayed': 'true'
      });
    }
    requestHash = lookup.hash;
  }

  const plans = (await listPlans()).filter((p) => p.isActive);
  const plan = plans.find((p) => p.id === body.planId || p.code === body.planId);
  if (!plan) return v1Error(event, 404, 'PLAN_NOT_FOUND', `Active package "${body.planId}" not found.`);

  const quantity = Math.min(Math.max(Math.floor(body.quantity ?? 1), 1), 100);
  const quote = await calculatePlanPrice({
    plan,
    marketCode: body.market ?? 'SA',
    tier: partnerPricingTier(auth.partner),
    quantity
  });

  const order = await createPartnerOrder({
    partnerId: auth.partner.id,
    externalRef: body.externalRef,
    planId: plan.id,
    market: quote.market,
    quantity,
    currency: quote.currency,
    totalMinor: quote.totalLocalMinor
  });

  await publishRealtimeEvent({
    topic: 'esim.provisioned',
    ownerScope: auth.partner.id,
    entityId: order.id,
    eventKey: `partner:order:${order.id}`,
    payload: { orderId: order.id, iccid: order.iccid, market: order.market, totalMinor: order.totalMinor, currency: order.currency }
  });

  const payload = { order, pricing: quote };
  if (idemKey) {
    await storeIdempotency('v1:partner:orders', auth.partner.id, idemKey, requestHash, 201, payload);
  }
  return v1Ok(event, payload, 201, { 'cache-control': 'private, no-store' });
};
