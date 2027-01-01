import type { RequestHandler } from './$types';
import { v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { getGlobalCatalog } from '$lib/server/global/catalogEngine';
import type { PricingTier } from '$lib/server/global/pricingEngine';
import type { TelecomProductCategory } from '$lib/server/global/providerOrchestrator';
import { GET as legacyPlansGet } from '../plans/+server';

/**
 * GET /api/v1/packages — Global Telecom Product Catalog.
 * Preserves 100% backward compatibility with existing `/api/v1/plans` when `market` & `category` are omitted,
 * and returns market-localized pricing, VAT, network operators & global categories when requested.
 */
export const GET: RequestHandler = async (event) => {
  const market = event.url.searchParams.get('market');
  const category = event.url.searchParams.get('category') as TelecomProductCategory | null;
  const promoCode = event.url.searchParams.get('promoCode');

  if (!market && !category && !promoCode) {
    return legacyPlansGet(event as unknown as Parameters<typeof legacyPlansGet>[0]);
  }

  const isAdmin = canLocals(event.locals, 'billing:read_all') || canLocals(event.locals, 'system:config');
  const requestedTier = (event.url.searchParams.get('tier') as PricingTier | null) ?? 'retail';
  const tier: PricingTier = isAdmin || requestedTier === 'retail' || requestedTier === 'business' ? requestedTier : 'retail';

  const catalog = await getGlobalCatalog({
    marketCode: market ?? 'SA',
    category,
    tier,
    promoCode,
    includeWholesale: isAdmin
  });

  return v1Ok(event, catalog, 200, {
    'cache-control': isAdmin ? 'private, no-store' : 'public, max-age=30, stale-while-revalidate=120'
  });
};
