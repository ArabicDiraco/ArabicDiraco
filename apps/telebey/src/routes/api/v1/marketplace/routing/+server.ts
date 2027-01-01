import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { isMarketplaceEnabled, type ProductCategoryGroup } from '$lib/server/marketplace/exchangeCore';
import { routeMarketplaceRequest, type RoutingPolicy } from '$lib/server/marketplace/pricingRoutingSettlement';

/** POST /api/v1/marketplace/routing — Smart Provider Routing across 6 deterministic policies (never auto-reroutes active subscribers). */
export const POST: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const body = (await event.request.json().catch(() => ({}))) as {
    country?: string;
    categoryGroup?: ProductCategoryGroup;
    quantity?: number;
    policy?: RoutingPolicy;
    preferredSupplierId?: string;
  };
  if (!body.country?.trim()) return v1Error(event, 400, 'VALIDATION_ERROR', 'country is required.');

  const result = await routeMarketplaceRequest({
    country: body.country,
    categoryGroup: body.categoryGroup,
    quantity: body.quantity,
    policy: body.policy,
    preferredSupplierId: body.preferredSupplierId
  });
  return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
};
