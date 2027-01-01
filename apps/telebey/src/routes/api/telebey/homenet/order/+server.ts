import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { orderHome } from '$lib/server/homenet';
import { notHere } from '$lib/server/open';
import { notifyNewOrder } from '$lib/server/slack/client';
import { sorry } from '$lib/server/sorry';

/** HomeNet for an address that got a yes. Paying goes like every other order, with /orders/[id]/pay. */
export const POST: RequestHandler = async (event) => {
  const { locals, request } = event;
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const no = notHere(event);
  if (no) return no;
  try {
    const order = await orderHome(await request.json(), locals.user);
    void notifyNewOrder(order).catch((err) => console.error('[slack]', err));
    return json({ order }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not place order.', 409);
  }
};
