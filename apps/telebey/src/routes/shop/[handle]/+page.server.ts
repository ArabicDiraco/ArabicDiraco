import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getCatalogProductDetail, searchCatalogProducts } from '$lib/server/catalog/store';
import { isSimProduct } from '$lib/server/priceItems';
import { listProducts } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ params }) => {
  const [products, publishedCatalog] = await Promise.all([
    listProducts(false),
    searchCatalogProducts({ status: 'published', limit: 500 }).catch(() => [])
  ]);

  const product = products.find((p) => p.handle === params.handle);
  if (product) {
    return {
      product: { ...product, sim: isSimProduct(product), isCatalog: false as const },
      catalogDetail: null,
      more: products.filter((p) => p.id !== product.id).slice(0, 4)
    };
  }

  // Only published, commercially priced catalog products resolve publicly (redirect to canonical /products/[brand]/[slug])
  const catSummary = publishedCatalog.find((c) => c.slug === params.handle && c.minRetailCents > 0);
  if (!catSummary) error(404, 'Product not found');
  const detail = await getCatalogProductDetail(catSummary.id);
  if (!detail) error(404, 'Product not found');
  redirect(301, `/products/${detail.product.brandSlug}/${detail.product.slug}`);
};
