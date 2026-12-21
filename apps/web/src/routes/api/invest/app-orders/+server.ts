import { json, type RequestHandler } from '@sveltejs/kit';
import { listDiracoAppOrders } from '$lib/server/diracoBank';

/** Returns pending investment orders sent from the website to the Diraco app for the signed-in user. */
export const GET: RequestHandler = async ({ locals, url }) => {
  if (!locals.user) {
    return json({ error: 'unauthorized' }, { status: 401, headers: { 'cache-control': 'no-store' } });
  }
  const symbol = url.searchParams.get('symbol')?.trim().toUpperCase() || undefined;
  const orders = await listDiracoAppOrders(locals.user.id, symbol);
  return json({ orders }, { headers: { 'cache-control': 'no-store' } });
};
