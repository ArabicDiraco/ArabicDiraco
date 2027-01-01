import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getStorefrontProductBySlug } from '$lib/server/catalog/storefront';
import { listUserWishlist } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ params, locals }) => {
  const data = await getStorefrontProductBySlug(params.brand, params.slug);
  if (!data) error(404, 'Product not found');
  const savedWishlist = locals.user ? await listUserWishlist(locals.user.id) : [];
  return {
    ...data,
    savedInWishlist: savedWishlist.some((w) => w.productId === data.product.shopId)
  };
};
