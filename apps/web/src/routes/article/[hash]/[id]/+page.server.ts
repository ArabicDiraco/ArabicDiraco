import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { Article } from '@arabicdiraco/sdk';
import { articleHref, categorySlug, type NewsItem } from '$lib/news/articleView';
import { byDate, getFeedNews } from '$lib/server/news/rss';
import { loadStory } from '$lib/server/news/story';
import { getContentSocial } from '$lib/server/socialStore';

const HASH_RE = /^[a-f0-9]{6,16}$/i;
const ID_RE = /^\d{6,12}$/;
const RELATED = 8;

export const load: PageServerLoad = async ({ locals, params }) => {
  const hash = params.hash.toLowerCase();
  const idNumber = params.id;
  const story = HASH_RE.test(hash) && ID_RE.test(idNumber) ? await loadStory(hash, idNumber, locals.arabicdiraco) : null;
  if (!story) throw error(404, { message: 'Article not found', code: 'NOT_FOUND' } as any);

  const { article, comments } = story;
  const section = categorySlug(article);
  const [social, cmsRelated, feedRelated] = await Promise.all([
    getContentSocial('Article', article.id, locals.user?.id).catch(() => ({
      likeCount: 0,
      isLiked: false,
      isSaved: false,
      shareCount: 0
    })),
    locals.arabicdiraco.getNews({ category: section, pageSize: RELATED }).catch(() => ({ items: [] as Article[] })),
    getFeedNews({ category: section }).catch(() => [] as NewsItem[])
  ]);

  const seen = new Set([`/article/${hash}/${idNumber}`]);
  const relatedArticles: Article[] = [];
  const add = (stories: NewsItem[]) => {
    for (const s of stories) {
      const href = articleHref(s);
      if (relatedArticles.length >= RELATED) return;
      if (seen.has(href)) continue;
      seen.add(href);
      relatedArticles.push(s);
    }
  };
  add([...(cmsRelated.items ?? []), ...feedRelated].sort(byDate));
  // A thin section is topped up with the latest of all sections.
  if (relatedArticles.length < 6) add(await getFeedNews().catch(() => []));

  return { article, comments, relatedArticles, social };
};
