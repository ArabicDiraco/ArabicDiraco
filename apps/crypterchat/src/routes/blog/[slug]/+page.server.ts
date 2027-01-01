import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getBlogPost, listBlogPosts } from '$lib/server/crypterStore';
import { renderMarkdown } from '$lib/markdown';

export const load: PageServerLoad = async ({ params }) => {
  const post = getBlogPost(params.slug);
  if (!post) throw error(404, 'Blog post not found');
  const rendered = renderMarkdown(post.bodyMarkdown);
  const related = listBlogPosts()
    .filter((p) => p.slug !== post.slug)
    .slice(0, 3);
  return {
    post,
    html: rendered.html,
    related
  };
};
