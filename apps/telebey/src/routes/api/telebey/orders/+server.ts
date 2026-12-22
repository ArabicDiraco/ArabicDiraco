import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin } from '$lib/server/adminAccess';
import { createOrder, listOrders } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (isAdmin) {
    const items = await listOrders();
    return json({ items });
  }
  if (!locals.user) {
    return json({ error: 'Sign in to view your orders.' }, { status: 401 });
  }
  const items = await listOrders({ userId: locals.user.id, userEmail: locals.user.email });
  return json({ items });
};

export const POST: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to place an order.' }, { status: 401 });
  }
  try {
    const body = await request.json();
    const order = await createOrder(
      {
        userId: locals.user?.id ?? null,
        userEmail: locals.user?.email ?? String(body.userEmail ?? 'customer@telebey.com'),
        userName: locals.user?.displayName ?? String(body.userName ?? 'Telebey Member'),
        items: body.items,
        currency: body.currency ?? 'USD'
      },
      isAdmin ? 'admin' : locals.user!.email
    );
    return json({ order }, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not place order.' }, { status: 400 });
  }
};
