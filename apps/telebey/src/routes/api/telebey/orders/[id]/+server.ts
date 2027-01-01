import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { problemHandled, stopPayment } from '$lib/server/cardPayment';
import { cancelOrder, markPaid, markSent } from '$lib/server/simFlow';
import { getOrder } from '$lib/server/telebeyStore';
import { sorry } from '$lib/server/sorry';

/** Moves an order on: paid, then sent (fulfilled), or cancelled at any point. `checked` puts away a payment problem. */
export const PATCH: RequestHandler = async ({ params, request }) => {
  try {
    const body = (await request.json()) as { status?: string; tracking?: string; checked?: boolean };
    const order = await getOrder(params.id);
    if (!order) return json({ error: 'Order not found.' }, { status: 404 });
    if (body.checked) {
      await problemHandled(order.id, 'admin');
      return json({ item: order });
    }
    const unpaid = order.status === 'processing';
    let item;
    if (body.status === 'paid') {
      if (unpaid) await stopPayment(order).catch(() => undefined);
      item = await markPaid(params.id, 'admin');
    } else if (body.status === 'fulfilled') item = await markSent(params.id, String(body.tracking ?? ''), 'admin');
    else if (body.status === 'cancelled') {
      if (unpaid) await stopPayment(order);
      const now = await getOrder(params.id);
      if (now?.status !== order.status) throw new Error('This order just changed. Reload and try again.');
      item = await cancelOrder(params.id, 'admin');
    } else return json({ error: 'Invalid order status.' }, { status: 400 });
    if (!item) return json({ error: 'Order not found.' }, { status: 404 });
    return json({ item });
  } catch (err) {
    return sorry(err, 'Could not update order.');
  }
};
