import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ownedBy } from '$lib/server/ownEmail';
import { cardPaymentsOn, deliveryCents } from '$lib/server/payments';
import { simOffer } from '$lib/server/simFlow';
import { listCountries } from '$lib/server/telebeySiteStore';
import { listOrders } from '$lib/server/telebeyStore';

/** What the iOS app needs to show an order form. The website's cart loads the same facts itself. */
export const GET: RequestHandler = async ({ locals }) => {
  const [offer, countries, orders] = await Promise.all([
    simOffer(),
    listCountries(false),
    locals.user ? listOrders(ownedBy(locals.user)) : []
  ]);
  return json(
    {
      esimAvailable: offer.esimsToOrder || offer.esims > 0,
      cardAvailable: offer.cards === null || offer.cards > 0,
      cardPayments: cardPaymentsOn(),
      deliveryCents: deliveryCents(),
      countries: countries.map((c) => c.name).sort(),
      lastAddress: orders.find((o) => o.shipping)?.shipping ?? null
    },
    { headers: { 'cache-control': 'no-store' } }
  );
};
