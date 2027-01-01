import type { RequestHandler } from './$types';
import { v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { toTmf620ProductOffering } from '$lib/server/b2b/tmfAdapter';
import { getGlobalCatalog } from '$lib/server/global/catalogEngine';
import { authenticatePartner, partnerPricingTier } from '$lib/server/global/partnerEngine';

/**
 * TM Forum TMF620 Product Catalog Management v4 Adapter.
 * Maps Telebey's existing global catalog cleanly to standards-compliant ProductOffering resources.
 */
export const GET: RequestHandler = async (event) => {
  const market = event.url.searchParams.get('market') ?? 'SA';
  const idFilter = event.url.searchParams.get('id');

  // If caller sends a partner key, compute their reseller tier automatically
  const partnerAuth = await authenticatePartner(event, 'catalog:read');
  const tier = partnerAuth.ok ? partnerPricingTier(partnerAuth.partner) : 'retail';

  const catalog = await getGlobalCatalog({ marketCode: market, tier });
  const baseUrl = siteUrl();
  const offerings = catalog.products
    .filter((p) => !idFilter || p.id === idFilter || p.code === idFilter)
    .map((p) => toTmf620ProductOffering(p, baseUrl));

  return v1Ok(
    event,
    {
      standard: 'TMF620_ProductCatalog_v4',
      market: catalog.market.countryCode,
      count: offerings.length,
      productOffering: offerings
    },
    200,
    { 'cache-control': partnerAuth.ok ? 'private, no-store' : 'public, max-age=30' }
  );
};
