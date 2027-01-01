import type { PageServerLoad } from './$types';
import { listStorefrontBrandSummary } from '$lib/server/catalog/storefront';

export const load: PageServerLoad = async () => {
  const brands = await listStorefrontBrandSummary();
  return { brands };
};
