import type { PageServerLoad } from './$types';
import { listStorefrontCategorySummary } from '$lib/server/catalog/storefront';

export const load: PageServerLoad = async () => {
  const summary = await listStorefrontCategorySummary();
  return { summary };
};
