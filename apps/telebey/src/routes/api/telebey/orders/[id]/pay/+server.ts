import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { paymentPage } from '$lib/server/cardPayment';
import { memberOrder } from '$lib/server/memberOrder';
import { cardPaymentsOn } from '$lib/server/payments';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async ({ params, locals, url }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const order = await memberOrder(params.id, locals.user);
  if (!order) return json({ error: 'Order not found.' }, { status: 404 });
  if (order.status !== 'processing') return json({ error: 'This order isn’t waiting for payment.' }, { status: 409 });
  // Orders from before a delivery price was set have to be agreed by hand.
  const priced = !order.shipping || order.items.some((i) => i.id === 'delivery');
  if (!cardPaymentsOn() || !priced) return json({ error: 'We’ll contact you about payment for this order.' }, { status: 409 });
  try {
    return json({ url: await paymentPage(order, url.origin) });
  } catch (err) {
    // Not 502 or 504: Cloudflare puts its own page in the place of those.
    return sorry(err, 'Payment could not start.', 503);
  }
};
