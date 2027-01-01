import type { PageServerLoad } from './$types';
import { payersOf } from '$lib/server/business';
import { myOrders } from '$lib/server/cardPayment';
import { ownedBy } from '$lib/server/ownEmail';
import { cardPaymentsOn } from '$lib/server/payments';
import { listSims } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async ({ locals, url }) => {
  if (!locals.user) return { orders: [], cardPayments: false, justPaid: null };
  const orders = await myOrders(locals.user); // first: a payment that just came in hands out the SIMs
  const [sims, payers] = await Promise.all([listSims(ownedBy(locals.user)), payersOf(orders, locals.user)]);
  const justPaid = orders.find((o) => o.id === url.searchParams.get('paid')) ?? null;
  return {
    orders: orders.map((o) => {
      const paying = o.paying || (o === justPaid && o.status === 'processing');
      return {
        ...o,
        paying,
        company: payers.get(o.businessId ?? '')?.name ?? '',
        toActivate: sims.some((s) => s.orderId === o.id && s.status === 'assigned'),
        canPay: o.status === 'processing' && !paying && cardPaymentsOn() && (!o.shipping || o.items.some((i) => i.id === 'delivery'))
      };
    }),
    cardPayments: cardPaymentsOn(),
    justPaid: justPaid && { id: justPaid.id, status: justPaid.status }
  };
};
