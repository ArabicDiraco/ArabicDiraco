import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getCommunityPost, listCommunityPosts } from '$lib/server/crypterStore';
import { renderMarkdown } from '$lib/markdown';

export const load: PageServerLoad = async ({ params }) => {
  const post = getCommunityPost(params.slug, true);
  if (!post) throw error(404, 'Discussion not found');
  const rendered = renderMarkdown(post.bodyMarkdown);
  const related = listCommunityPosts()
    .filter((p) => p.slug !== post.slug)
    .slice(0, 4);

  return {
    post,
    html: rendered.html,
    toc: rendered.toc,
    related
  };
};
