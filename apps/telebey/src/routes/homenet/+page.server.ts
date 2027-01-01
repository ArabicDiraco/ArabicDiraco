import type { PageServerLoad } from './$types';
import { managedBy } from '$lib/server/business';
import { lookAtPayments } from '$lib/server/cardPayment';
import { listAreas } from '$lib/server/homes';
import { homenetPackages, homenetRouters, homesForPage } from '$lib/server/homenet';
import { homenetCountries } from '$lib/server/open';
import { cardPaymentsOn, deliveryCents } from '$lib/server/payments';
import { getUserProfile } from '$lib/server/telebeySiteStore';
import { getOrder, type ApiOrder } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async ({ locals, setHeaders, url }) => {
  const { user } = locals;
  if (user) setHeaders({ 'cache-control': 'private, no-store' });
  const [areas, packages, routers, managed, profile] = await Promise.all([listAreas(), homenetPackages(), homenetRouters(), user ? managedBy(user) : [], user ? getUserProfile(user) : null]);
  const ids = managed.map((b) => b.id);
  let homes = user ? await homesForPage(user, ids) : [];
  let paying: string[] = [];
  const waiting = homes.flatMap((h) => (h.order?.status === 'processing' ? [h.order.id] : []));
  if (user && waiting.length) {
    // A payment that just came in hands out the SIM.
    const orders = (await Promise.all(waiting.map(getOrder))).filter((o): o is ApiOrder => !!o);
    paying = [...(await lookAtPayments(orders))];
    homes = await homesForPage(user, ids);
  }
  return {
    areas: areas.map(({ id, country, city, name, status }) => ({ id, country, city, name, status })),
    countries: homenetCountries(areas),
    packages, routers,
    delivery: deliveryCents(),
    cardPayments: cardPaymentsOn(),
    homes, paying,
    justPaid: url.searchParams.get('paid'),
    companies: managed.filter((b) => b.state === 'approved').map((b) => ({ id: b.id, name: b.name })),
    contact: { name: user?.displayName ?? '', phone: profile?.phone ?? '' }
  };
};
