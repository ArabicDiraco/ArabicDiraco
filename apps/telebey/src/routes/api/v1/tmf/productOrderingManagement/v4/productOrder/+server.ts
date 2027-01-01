import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { logPartnerApiCall } from '$lib/server/b2b/developerPortal';
import { toTmf622ProductOrder } from '$lib/server/b2b/tmfAdapter';
import {
  authenticatePartner,
  createPartnerOrder,
  listPartnerOrders,
  partnerPricingTier
} from '$lib/server/global/partnerEngine';
import { calculatePlanPrice } from '$lib/server/global/pricingEngine';
import { checkIdempotency, storeIdempotency, validateIdempotencyKey } from '$lib/server/idempotency';
import { listPlans } from '$lib/server/telebeyStore';

/** TM Forum TMF622 Product Ordering Management v4 Adapter (Partner-authenticated). */
export const GET: RequestHandler = async (event) => {
  const started = performance.now();
  const auth = await authenticatePartner(event, 'billing:read');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const orders = await listPartnerOrders(auth.partner.id);
  const baseUrl = siteUrl();
  const mapped = orders.map((o) => toTmf622ProductOrder(o, baseUrl));
  void logPartnerApiCall({ partnerId: auth.partner.id, method: 'GET', path: event.url.pathname, status: 200, durationMs: performance.now() - started });

  return v1Ok(event, { standard: 'TMF622_ProductOrder_v4', count: mapped.length, productOrder: mapped }, 200, {
    'cache-control': 'private, no-store'
  });
};

export const POST: RequestHandler = async (event) => {
  const started = performance.now();
  const auth = await authenticatePartner(event, 'orders:write');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  let idemKey: string | null = null;
  try {
    idemKey = validateIdempotencyKey(event.request.headers.get('idempotency-key'));
  } catch (err) {
    return v1Error(event, 400, 'INVALID_IDEMPOTENCY_KEY', err instanceof Error ? err.message : 'Invalid Idempotency-Key.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    externalId?: string;
    market?: string;
    productOrderItem?: { productOffering?: { id?: string }; quantity?: number }[];
  };
  const firstItem = body.productOrderItem?.[0];
  const offeringId = firstItem?.productOffering?.id;
  if (!offeringId) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'productOrderItem[0].productOffering.id is required.');
  }

  let requestHash = '';
  if (idemKey) {
    const lookup = await checkIdempotency('v1:tmf622:order', auth.partner.id, idemKey, body);
    if (lookup.hit) {
      if (lookup.conflict) return v1Error(event, 409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key payload conflict.');
      return v1Ok(event, lookup.body, lookup.statusCode, { 'cache-control': 'private, no-store', 'x-idempotent-replayed': 'true' });
    }
    requestHash = lookup.hash;
  }

  const plans = (await listPlans()).filter((p) => p.isActive);
  const plan = plans.find((p) => p.id === offeringId || p.code === offeringId);
  if (!plan) return v1Error(event, 404, 'OFFERING_NOT_FOUND', `ProductOffering "${offeringId}" not found.`);

  const quantity = Math.min(Math.max(Math.floor(firstItem?.quantity ?? 1), 1), 100);
  const quote = await calculatePlanPrice({
    plan,
    marketCode: body.market ?? 'SA',
    tier: partnerPricingTier(auth.partner),
    quantity
  });

  const order = await createPartnerOrder({
    partnerId: auth.partner.id,
    externalRef: body.externalId,
    planId: plan.id,
    market: quote.market,
    quantity,
    currency: quote.currency,
    totalMinor: quote.totalLocalMinor
  });

  const payload = { standard: 'TMF622_ProductOrder_v4', productOrder: toTmf622ProductOrder(order, siteUrl()) };
  if (idemKey) await storeIdempotency('v1:tmf622:order', auth.partner.id, idemKey, requestHash, 201, payload);
  void logPartnerApiCall({ partnerId: auth.partner.id, method: 'POST', path: event.url.pathname, status: 201, durationMs: performance.now() - started });

  return v1Ok(event, payload, 201, { 'cache-control': 'private, no-store' });
};
