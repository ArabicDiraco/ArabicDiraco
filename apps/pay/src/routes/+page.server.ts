import type { PageServerLoad } from './$types';
import { listPosts } from '$lib/server/blog';

/** Home: the newest blog posts fill the guides slider (built-in guides when there are none). */
export const load: PageServerLoad = async ({ fetch }) => ({ posts: await listPosts(fetch, 9) });
