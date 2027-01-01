import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { stopPayment } from '$lib/server/cardPayment';
import { memberOrder } from '$lib/server/memberOrder';
import { cancelOrder } from '$lib/server/simFlow';
import { sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const order = await memberOrder(params.id, locals.user);
  if (!order) return json({ error: 'Order not found.' }, { status: 404 });
  try {
    if (order.status === 'processing') await stopPayment(order);
    return json({ item: await cancelOrder(order.id, locals.user.email, true) });
  } catch (err) {
    return sorry(err, 'Could not cancel.', 409);
  }
};
