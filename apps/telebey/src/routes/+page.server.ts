import type { PageServerLoad } from './$types';
import { publicPlans } from '$lib/server/publicPlans';
import { appStoreUrl } from '$lib/server/appStore';
import { getHomepageStorefrontSections } from '$lib/server/catalog/storefront';
import { listCountries } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async () => {
  const [plans, countries, storefront] = await Promise.all([
    publicPlans(),
    listCountries(false),
    getHomepageStorefrontSections().catch(() => ({ featured: [], newArrivals: [], bestSellers: [], categoryGroups: [] }))
  ]);
  return { plans, countries, storefront, appStoreUrl: appStoreUrl() };
};
