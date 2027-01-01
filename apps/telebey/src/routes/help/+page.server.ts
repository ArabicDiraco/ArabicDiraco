import type { PageServerLoad } from './$types';
import { listCommunityPosts, listMessages, listStores } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals }) => {
  const [stores, { posts }, messages] = await Promise.all([
    listStores(false),
    listCommunityPosts(locals.user?.id ?? null),
    locals.user ? listMessages(locals.user.id) : Promise.resolve([])
  ]);
  return {
    hasStores: stores.length > 0,
    posts: posts.slice(0, 12),
    messages
  };
};
