import type { PageServerLoad } from './$types';
import { listUserWishlist } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) return { savedItems: [] };
  const savedItems = await listUserWishlist(locals.user.id);
  return { savedItems };
};
