import type { PageServerLoad } from './$types';
import { listBlogPosts } from '$lib/server/crypterStore';

export const load: PageServerLoad = async () => {
  return { posts: listBlogPosts() };
};
