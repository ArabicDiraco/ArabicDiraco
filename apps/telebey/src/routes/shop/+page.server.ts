import type { PageServerLoad } from './$types';
import { lowestPrice } from '$lib/data/telebey';
import { listStorefrontBrandSummary, listStorefrontCategorySummary, listStorefrontProducts } from '$lib/server/catalog/storefront';
import { publicPlans } from '$lib/server/publicPlans';
import { listUserWishlist } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals }) => {
  const [products, categorySummary, brands, savedWishlist, plans] = await Promise.all([
    listStorefrontProducts(),
    listStorefrontCategorySummary(),
    listStorefrontBrandSummary(),
    locals.user ? listUserWishlist(locals.user.id) : Promise.resolve([]),
    publicPlans()
  ]);

  return {
    products,
    categoryGroups: categorySummary.groups,
    pendingPricingCount: categorySummary.totalPendingPricing,
    brands: brands.slice(0, 12),
    savedWishlist,
    planFrom: lowestPrice(plans)
  };
};
