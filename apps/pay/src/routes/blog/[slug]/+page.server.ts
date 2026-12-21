import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPost, listPosts } from '$lib/server/blog';

export const load: PageServerLoad = async ({ params, fetch }) => {
  const post = await getPost(params.slug, fetch);
  if (!post) error(404, 'This blog post could not be found.');
  const more = (await listPosts(fetch, 4)).filter((p) => p.slug !== post.slug).slice(0, 3);
  return { post, more };
};
