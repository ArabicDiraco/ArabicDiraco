import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import {
  API_MARKETPLACE_CATALOG,
  subscribeAppToMarketplaceApi,
  type CommercialPlanModel,
  type MarketplaceCategory
} from '$lib/server/developers/apiMarketplace';
import { listDeveloperApps } from '$lib/server/developers/devApps';
import { SUPPORTED_SDK_LANGUAGES } from '$lib/server/developers/devAnalyticsAndAi';

/** GET /api/v1/developers/marketplace — Public 5-category API Catalogue & Commercial Marketplace. */
export const GET: RequestHandler = async (event) => {
  const cat = event.url.searchParams.get('category')?.toUpperCase() as MarketplaceCategory | undefined;
  const products = cat ? API_MARKETPLACE_CATALOG.filter((p) => p.category === cat) : API_MARKETPLACE_CATALOG;
  return v1Ok(
    event,
    {
      categories: ['CUSTOMER', 'PRODUCT', 'TELECOM', 'FINANCIAL', 'PARTNER'],
      supportedSdkLanguages: SUPPORTED_SDK_LANGUAGES,
      transparentPricingPolicy: 'Developers are never charged without explicit pricing agreement acceptance.',
      count: products.length,
      products
    },
    200,
    { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' }
  );
};

/** POST /api/v1/developers/marketplace — Subscribe a developer application to a marketplace API product. */
export const POST: RequestHandler = async (event) => {
  const user = event.locals.user;
  const isAdmin = Boolean(event.locals.admin);
  if (!user && !isAdmin) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const body = (await event.request.json().catch(() => ({}))) as {
    appId?: string;
    apiProductId?: string;
    commercialModel?: CommercialPlanModel;
    explicitAgreementAccepted?: boolean;
  };
  if (!body.appId || !body.apiProductId || !body.commercialModel) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'appId, apiProductId, and commercialModel are required.');
  }

  if (!isAdmin) {
    const owned = (await listDeveloperApps(user!.id)).some((a) => a.id === body.appId);
    if (!owned) return v1Error(event, 403, 'FORBIDDEN', 'Application does not belong to this developer.');
  }

  try {
    const sub = await subscribeAppToMarketplaceApi({
      appId: body.appId,
      apiProductId: body.apiProductId,
      commercialModel: body.commercialModel,
      explicitAgreementAccepted: Boolean(body.explicitAgreementAccepted)
    });
    return v1Ok(event, { subscription: sub }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'MARKETPLACE_SUBSCRIBE_ERROR', err instanceof Error ? err.message : 'Subscription failed.');
  }
};
