import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { buyerLines } from '$lib/server/business';
import { sellerLines } from '$lib/server/company';
import { memberOrder } from '$lib/server/memberOrder';

export const load: PageServerLoad = async ({ locals, params, url, setHeaders }) => {
  if (!locals.user) redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
  const order = await memberOrder(params.id, locals.user);
  // Only once it is paid: before that there is nothing to invoice.
  const paid = order && (order.status === 'paid' || order.status === 'fulfilled' || order.refundedCents > 0);
  if (!paid) error(404, 'Not found');
  setHeaders({ 'cache-control': 'private, no-store' });
  return { order, seller: await sellerLines(), buyer: await buyerLines(order) };
};
