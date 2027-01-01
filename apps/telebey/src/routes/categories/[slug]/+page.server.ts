import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { CATALOG_CATEGORIES, STOREFRONT_CATEGORY_GROUPS } from '$lib/server/catalog/categories';
import { listStorefrontCategorySummary, listStorefrontProducts } from '$lib/server/catalog/storefront';

export const load: PageServerLoad = async ({ params, url }) => {
  const slug = params.slug.trim().toLowerCase();
  const group = STOREFRONT_CATEGORY_GROUPS.find((g) => g.slug === slug);
  const sub = CATALOG_CATEGORIES.find((c) => c.slug === slug);
  if (!group && !sub) error(404, 'Category not found');

  const parentGroup = group ?? STOREFRONT_CATEGORY_GROUPS.find((g) => g.slug === sub!.storefrontGroup)!;
  const sortParam = (url.searchParams.get('sort') || 'featured') as 'featured' | 'low' | 'high' | 'newest';
  const brand = url.searchParams.get('brand') || undefined;
  const q = url.searchParams.get('q') || undefined;

  const [products, summary] = await Promise.all([
    listStorefrontProducts({ category: slug, brand, q, sort: sortParam }),
    listStorefrontCategorySummary()
  ]);

  const groupMeta = summary.groups.find((g) => g.slug === parentGroup.slug)!;

  return {
    slug,
    title: group ? group.name : sub!.name,
    description: group ? group.description : `${sub!.name} in ${parentGroup.name} at Telebey.`,
    parentGroup,
    isSubcategory: !group,
    subcategories: groupMeta.subcategories,
    catalogCount: group ? groupMeta.catalogCount : groupMeta.subcategories.find((s) => s.slug === slug)?.catalogCount ?? 0,
    products
  };
};
