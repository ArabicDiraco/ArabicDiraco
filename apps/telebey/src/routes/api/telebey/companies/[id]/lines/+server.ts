import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { blockBusinessLine, handLine, orderLines, renewLines } from '$lib/server/business';
import { notHere } from '$lib/server/open';
import { notifyNewOrder } from '$lib/server/slack/client';
import { sorry } from '$lib/server/sorry';

/** `order` and `renew` give back an order to pay with /orders/[id]/pay. `hand` gives a line to somebody, `block` is for a lost SIM. */
export const POST: RequestHandler = async (event) => {
  const { locals, params, request } = event;
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = await request.json();
    if (body.action === 'order') {
      const no = notHere(event);
      if (no) return no;
      const order = await orderLines(params.id, body, locals.user);
      void notifyNewOrder(order).catch((err) => console.error('[slack]', err));
      return json({ order }, { status: 201 });
    }
    // Like renewing a line of your own, this works abroad too.
    if (body.action === 'renew') return json({ order: await renewLines(params.id, body, locals.user) }, { status: 201 });
    if (body.action === 'hand') await handLine(params.id, body, locals.user);
    else if (body.action === 'block') await blockBusinessLine(params.id, String(body.simId ?? ''), locals.user);
    else return json({ error: 'Unknown action.' }, { status: 400 });
    return json({ ok: true });
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 409);
  }
};
