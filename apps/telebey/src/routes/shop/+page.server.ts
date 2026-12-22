import type { PageServerLoad } from './$types';
import { listProducts, listUserWishlist } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals }) => {
  const [products, savedWishlist] = await Promise.all([
    listProducts(false),
    locals.user ? listUserWishlist(locals.user.id) : Promise.resolve([])
  ]);
  return { products, savedWishlist };
};
