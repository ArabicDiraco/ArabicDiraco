import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { myOrders } from '$lib/server/cardPayment';
import { checkIdempotency, storeIdempotency, validateIdempotencyKey } from '$lib/server/idempotency';
import { deliveryCents } from '$lib/server/payments';
import { priceItems } from '$lib/server/priceItems';
import { readShipping } from '$lib/server/shipping';
import { checkSims, releaseProductStock, takeProductStock } from '$lib/server/simFlow';
import { notifyNewOrder } from '$lib/server/slack/client';
import { createOrder, type ApiOrderItem } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const orders = await myOrders(user);
  return v1Ok(event, { count: orders.length, orders }, 200, { 'cache-control': 'private, no-store' });
};

/** Idempotent order creation protected by the standard Idempotency-Key header. */
export const POST: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  let idemKey: string | null = null;
  try {
    idemKey = validateIdempotencyKey(event.request.headers.get('idempotency-key'));
  } catch (err) {
    return v1Error(event, 400, 'INVALID_IDEMPOTENCY_KEY', err instanceof Error ? err.message : 'Invalid Idempotency-Key.');
  }

  try {
    const body = (await event.request.json()) as {
      items?: { id?: string; quantity?: number }[];
      simType?: 'esim' | 'physical';
      shipping?: Record<string, unknown> | null;
      totalCents?: number;
    };

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'At least one order item is required.');
    }

    let requestHash = '';
    if (idemKey) {
      const lookup = await checkIdempotency('v1:orders:create', user.id, idemKey, body);
      if (lookup.hit) {
        if (lookup.conflict) {
          return v1Error(event, 409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key was already used with a different request payload.');
        }
        return v1Ok(event, lookup.body, lookup.statusCode, {
          'cache-control': 'private, no-store',
          'x-idempotent-replayed': 'true'
        });
      }
      requestHash = lookup.hash;
    }

    const simType = body.simType === 'esim' ? 'esim' : 'physical';
    const items: ApiOrderItem[] = await priceItems(body.items, simType);
    await checkSims(items, simType);
    const shipping = items.some((i) => i.simType !== 'esim') ? readShipping(body.shipping) : null;
    const delivery = deliveryCents();
    if (shipping && delivery !== null) {
      items.push({ id: 'delivery', productName: 'Delivery', variantName: shipping.country, unitPrice: delivery, quantity: 1 });
    }

    const totalCents = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    if (body.totalCents !== undefined && body.totalCents !== totalCents) {
      return v1Error(event, 409, 'PRICE_CHANGED', 'A price has changed. Review the updated total and try again.', {
        expectedTotalCents: totalCents
      });
    }

    await takeProductStock(items);
    try {
      const order = await createOrder(
        {
          userId: user.id,
          userEmail: user.email,
          userName: user.displayName,
          items,
          status: 'processing',
          shipping,
          stockTaken: true,
          requestKey: idemKey
        },
        user.email
      );
      void notifyNewOrder(order).catch((err) => console.error('[slack]', err));
      const payload = { order };
      if (idemKey) {
        await storeIdempotency('v1:orders:create', user.id, idemKey, requestHash, 201, payload);
      }
      return v1Ok(event, payload, 201, { 'cache-control': 'private, no-store' });
    } catch (err) {
      await releaseProductStock(items);
      throw err;
    }
  } catch (err) {
    return v1Error(event, 400, 'ORDER_ERROR', err instanceof Error ? err.message : 'Could not place order.');
  }
};
