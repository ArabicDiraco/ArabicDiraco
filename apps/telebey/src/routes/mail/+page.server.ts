import type { PageServerLoad } from './$types';
import { listCommunityPosts, listMessages } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals }) => {
  const [{ posts, topics }, messages] = await Promise.all([
    listCommunityPosts(locals.user?.id ?? null),
    locals.user ? listMessages(locals.user.id) : Promise.resolve([])
  ]);
  return {
    messages,
    posts: posts.slice(0, 12),
    topics
  };
};
