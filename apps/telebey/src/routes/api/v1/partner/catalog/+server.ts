import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { getGlobalCatalog } from '$lib/server/global/catalogEngine';
import { authenticatePartner, partnerPricingTier } from '$lib/server/global/partnerEngine';
import type { TelecomProductCategory } from '$lib/server/global/providerOrchestrator';

/** GET /api/v1/partner/catalog — Partner & reseller catalog with tier pricing, coverage, and network operators. */
export const GET: RequestHandler = async (event) => {
  const auth = await authenticatePartner(event, 'catalog:read');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const market = event.url.searchParams.get('market') ?? 'SA';
  const category = (event.url.searchParams.get('category') as TelecomProductCategory | null) ?? null;

  const catalog = await getGlobalCatalog({
    marketCode: market,
    category,
    tier: partnerPricingTier(auth.partner),
    includeWholesale: false
  });

  return v1Ok(
    event,
    {
      partner: {
        id: auth.partner.id,
        name: auth.partner.name,
        tier: auth.partner.tier,
        whiteLabelBrand: auth.partner.whiteLabelBrand || null,
        requestsThisMonth: auth.partner.requestsThisMonth,
        monthlyQuota: auth.partner.monthlyQuota
      },
      ...catalog
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};
