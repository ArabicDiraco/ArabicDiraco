import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { updateOrderStatus, type ApiOrder } from '$lib/server/telebeyStore';

const ALLOWED = new Set<ApiOrder['status']>(['paid', 'processing', 'fulfilled', 'cancelled']);

export const PATCH: RequestHandler = async ({ params, request }) => {
  try {
    const body = (await request.json()) as { status?: ApiOrder['status'] };
    if (!body.status || !ALLOWED.has(body.status)) {
      return json({ error: 'Invalid order status.' }, { status: 400 });
    }
    const item = await updateOrderStatus(params.id, body.status, 'admin');
    if (!item) return json({ error: 'Order not found.' }, { status: 404 });
    return json({ item });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not update order.' }, { status: 400 });
  }
};
