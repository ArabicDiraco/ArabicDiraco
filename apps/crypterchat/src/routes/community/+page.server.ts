import type { PageServerLoad } from './$types';
import { COMMUNITY_TAGS, listCommunityPosts } from '$lib/server/crypterStore';

export const load: PageServerLoad = async ({ url }) => {
  const q = url.searchParams.get('q') || '';
  const tag = url.searchParams.get('tag') || 'all';
  const sortRaw = url.searchParams.get('sortBy');
  const sortBy: 'latest' | 'popular' | 'comments' =
    sortRaw === 'popular' || sortRaw === 'comments' ? sortRaw : 'latest';

  return {
    posts: listCommunityPosts({ q, tag, sortBy }),
    tags: [...COMMUNITY_TAGS],
    initialQ: q,
    initialTag: tag,
    initialSort: sortBy
  };
};
