import type { PageServerLoad } from './$types';
import { listPosts } from '$lib/server/blog';

export const load: PageServerLoad = async ({ fetch }) => ({ posts: await listPosts(fetch, 24) });
