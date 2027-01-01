import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listStorefrontBrandSummary, listStorefrontProducts } from '$lib/server/catalog/storefront';

export const load: PageServerLoad = async ({ params }) => {
  const slug = params.slug.trim().toLowerCase();
  const [brands, products] = await Promise.all([
    listStorefrontBrandSummary(),
    listStorefrontProducts({ brand: slug })
  ]);
  const brand = brands.find((b) => b.slug === slug);
  if (!brand) error(404, 'Brand not found');

  return { brand, products };
};
