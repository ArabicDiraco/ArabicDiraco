import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { refundOrder } from '$lib/server/simFlow';
import { sorry } from '$lib/server/sorry';

/** Admin only. `cents` goes back on the card if Stripe took the payment, otherwise it is only written down. */
export const POST: RequestHandler = async ({ params, request }) => {
  try {
    const body = await request.json();
    const item = await refundOrder(params.id, Number(body.cents), 'admin');
    return item ? json({ item }) : json({ error: 'Order not found.' }, { status: 404 });
  } catch (err) {
    return sorry(err, 'Could not refund this order.');
  }
};
