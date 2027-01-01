import type { PageServerLoad } from './$types';
import { businessesOf, businessPage } from '$lib/server/business';
import { lookAtPayments } from '$lib/server/cardPayment';
import { homesOf } from '$lib/server/homes';
import { sellsIn } from '$lib/server/open';
import { cardPaymentsOn, deliveryCents } from '$lib/server/payments';
import { simOffer } from '$lib/server/simFlow';
import { listCountries } from '$lib/server/telebeySiteStore';
import { forEverybody, listBusinessOrders, listPlans } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
  const { user } = locals;
  const mine = user ? await businessesOf(user) : [];
  const runs = mine.filter((b) => b.role !== 'member');
  const chosen = runs.find((b) => b.business.id === url.searchParams.get('id')) ?? runs[0];
  const base = {
    companies: runs.map((b) => ({ id: b.business.id, name: b.business.name })),
    /** Companies that gave them a line, without a say in it. */
    lineFrom: mine.filter((b) => b.role === 'member').map((b) => b.business.name)
  };
  if (!user || !chosen) return { ...base, company: null };
  setHeaders({ 'cache-control': 'private, no-store' });

  const before = await listBusinessOrders(chosen.business.id);
  const paying = await lookAtPayments(before); // first: a payment that just came in hands out the SIMs
  const [company, plans, offer, countries, homes] = await Promise.all([
    businessPage(user, chosen.business.id),
    listPlans(false),
    simOffer(),
    listCountries(false),
    homesOf(user, [chosen.business.id])
  ]);
  const justPaid = company?.orders.find((o) => o.id === url.searchParams.get('paid'));
  const sent = before.find((o) => o.shipping && !o.items.some((i) => i.homeId))?.shipping;
  return {
    ...base,
    company: company && {
      ...company,
      orders: company.orders.map((o) => ({ ...o, paying: o.status === 'processing' && (paying.has(o.id) || o === justPaid) })),
      homes: homes.filter((h) => h.businessId === chosen.business.id && h.state !== 'ended').length
    },
    plans: plans.filter((p) => p.kind === 'plan').sort((a, b) => a.priceCents - b.priceCents).map(forEverybody),
    topups: plans.filter((p) => p.kind === 'topup').map(forEverybody),
    offer,
    delivery: deliveryCents(),
    cardPayments: cardPaymentsOn(),
    countries: countries.map((c) => c.name).sort(),
    sells: sellsIn(),
    lastAddress: sent ?? { name: user.displayName, phone: '', address: chosen.business.address, city: chosen.business.city, postcode: '', country: '' },
    justPaid: justPaid ? justPaid.status : null
  };
};
