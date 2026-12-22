import type { PageServerLoad } from './$types';
import { listCommunityPosts } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals }) => {
  const { posts, topics } = await listCommunityPosts(locals.user?.id ?? null);
  return { posts, topics };
};
