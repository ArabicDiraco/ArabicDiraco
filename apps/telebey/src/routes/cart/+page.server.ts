import type { PageServerLoad } from './$types';
import { ownedBy } from '$lib/server/ownEmail';
import { cardPaymentsOn, deliveryCents } from '$lib/server/payments';
import { isSimProduct } from '$lib/server/priceItems';
import { simOffer } from '$lib/server/simFlow';
import { listCountries, listProducts } from '$lib/server/telebeySiteStore';
import { listOrders, listPlans } from '$lib/server/telebeyStore';

export const load: PageServerLoad = async ({ locals, url }) => {
  const [plans, products, offer, countries, orders] = await Promise.all([
    listPlans(false).then((all) => all.filter((p) => p.kind === 'plan')),
    listProducts(false),
    simOffer(),
    listCountries(false),
    locals.user ? listOrders(ownedBy(locals.user)) : []
  ]);
  // /cart?add=… is where the buttons lead, so choosing something works before the page has its JavaScript.
  const wanted = url.searchParams.get('add');
  const plan = plans.find((p) => p.id === wanted);
  const product = products.find((p) => p.id === wanted);
  return {
    add: plan
      ? { id: plan.id, productName: plan.name, variantName: `${plan.dataLabel}, ${plan.validityDays} days`, unitPrice: plan.priceCents, image: '/products/plan-sim.svg' }
      : product
        ? { id: product.id, productName: product.name, variantName: product.category, unitPrice: product.priceCents, image: product.image }
        : null,
    // Today's price for everything on sale, so an old cart never shows an old price.
    catalogue: Object.fromEntries([
      ...plans.map((p) => [p.id, { price: p.priceCents, sim: true, plan: true }] as const),
      ...products.map((p) => [p.id, { price: p.priceCents, sim: isSimProduct(p), plan: false }] as const)
    ]),
    offer,
    cardPayments: cardPaymentsOn(),
    delivery: deliveryCents(),
    countries: countries.map((c) => c.name).sort(),
    lastAddress: orders.find((o) => o.shipping)?.shipping ?? null
  };
};
