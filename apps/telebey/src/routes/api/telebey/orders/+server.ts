import { createHash } from 'node:crypto';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { myOrders, paymentProblems } from '$lib/server/cardPayment';
import { priceItems } from '$lib/server/priceItems';
import { deliveryCents } from '$lib/server/payments';
import { readShipping, SHIPPING } from '$lib/server/shipping';
import { checkSims, releaseProductStock, takeProductStock } from '$lib/server/simFlow';
import { createOrder, listOrders, listSims, orderWithKey, type ApiOrderItem } from '$lib/server/telebeyStore';
import { notifyNewOrder } from '$lib/server/slack/client';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ request, locals }) => {
  const isAdmin = !!locals.admin;
  if (isAdmin) {
    // Admin packs orders, so it also needs to know which SIMs go in each one.
    const [items, sims, problems] = await Promise.all([listOrders(), listSims(), paymentProblems()]);
    return json({
      items: items.map((o) => ({
        ...o,
        paymentProblem: problems.get(o.id) ?? '',
        sims: sims.filter((s) => s.orderId === o.id).map((s) => ({ iccid: s.iccid, simType: s.simType, service: s.planName, status: s.status }))
      }))
    });
  }
  if (!locals.user) {
    return json({ error: 'Sign in to view your orders.' }, { status: 401 });
  }
  return json({ items: await myOrders(locals.user) });
};

/** `cart` is the cart's own number. The same cart sent twice, with nothing changed, is one order. */
function keyOf(body: { cart?: unknown; items?: { id?: unknown; quantity?: unknown }[]; simType?: unknown; shipping?: Record<string, unknown> | null; totalCents?: unknown }): string | null {
  if (!body.cart || !Array.isArray(body.items)) return null;
  // Field by field: apps don't always send them in the same order.
  const items = body.items.map((i) => `${i?.id} ${i?.quantity}`).sort();
  const address = Object.keys(SHIPPING).map((k) => String(body.shipping?.[k] ?? ''));
  return createHash('sha256').update(JSON.stringify([String(body.cart), items, body.simType, address, body.totalCents])).digest('hex');
}

export const POST: RequestHandler = async ({ request, locals }) => {
  const isAdmin = !!locals.admin;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to place an order.' }, { status: 401 });
  }
  try {
    const body = await request.json();
    if (isAdmin) {
      const order = await createOrder(
        {
          userId: null,
          userEmail: String(body.userEmail ?? ''),
          userName: String(body.userName ?? ''),
          items: body.items,
          currency: body.currency ?? 'USD',
          status: 'paid'
        },
        'admin'
      );
      return json({ order }, { status: 201 });
    }

    const user = locals.user!;
    const requestKey = keyOf(body);
    const earlier = requestKey ? await orderWithKey(user.id, requestKey) : null;
    if (earlier) return json({ order: earlier });

    const simType = body.simType === 'esim' ? 'esim' : 'physical';
    const items: ApiOrderItem[] = await priceItems(body.items, simType);
    await checkSims(items, simType);
    const shipping = items.some((i) => i.simType !== 'esim') ? readShipping(body.shipping) : null;
    const delivery = deliveryCents();
    if (shipping && delivery !== null) {
      items.push({ id: 'delivery', productName: 'Delivery', variantName: shipping.country, unitPrice: delivery, quantity: 1 });
    }
    // The customer agreed to the total on their screen. Prices can change while a cart is open.
    const totalCents = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    if (body.totalCents !== undefined && body.totalCents !== totalCents) {
      return json({ error: 'A price has changed. Check the new total and order again.' }, { status: 409 });
    }
    await takeProductStock(items);
    try {
      const order = await createOrder(
        { userId: user.id, userEmail: user.email, userName: user.displayName, items, status: 'processing', shipping, stockTaken: true, requestKey },
        user.email
      );
      void notifyNewOrder(order).catch((err) => console.error('[slack]', err));
      return json({ order }, { status: 201 });
    } catch (err) {
      await releaseProductStock(items);
      const twin = requestKey ? await orderWithKey(user.id, requestKey) : null;
      if (twin) return json({ order: twin });
      throw err;
    }
  } catch (err) {
    return sorry(err, 'Could not place order.');
  }
};
