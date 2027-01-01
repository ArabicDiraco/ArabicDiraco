import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { toTmf637ProductInventory } from '$lib/server/b2b/tmfAdapter';
import { authenticatePartner, listPartnerOrders } from '$lib/server/global/partnerEngine';

/** TM Forum TMF637 Product Inventory Management v4 Adapter (Partner-authenticated). */
export const GET: RequestHandler = async (event) => {
  const auth = await authenticatePartner(event, 'subscriptions:read');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const orders = await listPartnerOrders(auth.partner.id);
  const baseUrl = siteUrl();
  const products = orders.map((o) => toTmf637ProductInventory(o, baseUrl));
  return v1Ok(event, { standard: 'TMF637_ProductInventory_v4', count: products.length, product: products }, 200, {
    'cache-control': 'private, no-store'
  });
};
