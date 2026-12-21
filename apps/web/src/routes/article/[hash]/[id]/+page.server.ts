import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { Article, ArticleComment } from '@arabicdiraco/sdk';
import { articleRouteParts, categorySlug, type NewsItem } from '$lib/news/articleView';
import { byDate, getFeedNews } from '$lib/server/news/rss';
import {
  fetchExternalReaderContent,
  getStoredArticle,
  indexArticles,
  recordToArticle,
  updateStoredArticleContent
} from '$lib/server/news/articleStore';
import { getContentSocial } from '$lib/server/socialStore';

const HASH_RE = /^[a-f0-9]{6,16}$/i;
const ID_RE = /^\d{6,12}$/;

export const load: PageServerLoad = async ({ locals, params }) => {
  const hash = params.hash.toLowerCase();
  const idNumber = params.id;
  if (!HASH_RE.test(hash) || !ID_RE.test(idNumber)) {
    throw error(404, { message: 'Article not found', code: 'NOT_FOUND' } as any);
  }

  let stored = await getStoredArticle(hash, idNumber);

  // If not indexed yet (e.g. cold cache or direct link), scan live feeds & CMS once
  if (!stored) {
    const [feed, cms] = await Promise.all([
      getFeedNews().catch(() => [] as NewsItem[]),
      locals.arabicdiraco.getNews({ page: 1, pageSize: 100 }).catch(() => ({ items: [] as Article[] }))
    ]);
    const pool: NewsItem[] = [...(cms.items || []), ...feed];
    const match = pool.find((a) => {
      const parts = articleRouteParts(a);
      return parts.hash === hash && parts.idNumber === idNumber;
    });
    if (match) {
      await indexArticles([match]);
      stored = await getStoredArticle(hash, idNumber);
    }
  }

  if (!stored) {
    throw error(404, { message: 'Article not found', code: 'NOT_FOUND' } as any);
  }

  let article: Article;
  let comments: ArticleComment[] = [];

  if (stored.sourceType === 'cms' && (stored.cmsSlug || stored.articleId)) {
    const full = await locals.arabicdiraco
      .getArticleBySlugOrId(stored.cmsSlug || stored.articleId)
      .catch(() => null);
    article = full ?? recordToArticle(stored);
    if (full) {
      comments = await locals.arabicdiraco.getComments(full.id, 'Article').catch(() => []);
    }
  } else {
    // External RSS story: fetch clean readable paragraphs & hero photo once on the server
    const missingBodyOrImage = !stored.bodyText || stored.bodyText.length < 350 || !stored.imageUrl;
    const staleEmpty = missingBodyOrImage
      ? !stored.fetchedAt || Date.now() - Date.parse(stored.fetchedAt) > 10 * 60_000
      : false;
    if (stored.externalUrl && staleEmpty) {
      const extracted = await fetchExternalReaderContent(stored.externalUrl);
      await updateStoredArticleContent(hash, idNumber, {
        bodyText: extracted.bodyText,
        imageUrl: extracted.imageUrl,
        authorName: extracted.authorName,
        summary: extracted.summary
      }).catch(() => {});
      stored = {
        ...stored,
        bodyText: extracted.bodyText || stored.bodyText,
        imageUrl: stored.imageUrl || extracted.imageUrl || null,
        authorName: extracted.authorName || stored.authorName,
        summary: stored.summary || extracted.summary || null,
        fetchedAt: new Date().toISOString()
      };
    }
    article = recordToArticle(stored);
  }

  const section = categorySlug(article);
  const [social, cmsRelated, feedRelated] = await Promise.all([
    getContentSocial('Article', article.id, locals.user?.id).catch(() => ({
      likeCount: 0,
      isLiked: false,
      isSaved: false,
      shareCount: 0
    })),
    locals.arabicdiraco.getNews({ category: section, pageSize: 8 }).catch(() => ({ items: [] as Article[] })),
    getFeedNews({ category: section }).catch(() => [] as NewsItem[])
  ]);

  const seen = new Set<string>([`${hash}/${idNumber}`]);
  const combinedRelated: NewsItem[] = [...(cmsRelated.items || []), ...feedRelated].sort(byDate);
  const relatedArticles: Article[] = [];
  for (const candidate of combinedRelated) {
    const p = articleRouteParts(candidate);
    const key = `${p.hash}/${p.idNumber}`;
    if (seen.has(key)) continue;
    seen.add(key);
    relatedArticles.push(candidate);
    if (relatedArticles.length >= 8) break;
  }

  if (relatedArticles.length < 6) {
    const fallbackFeed = await getFeedNews().catch(() => [] as NewsItem[]);
    for (const candidate of fallbackFeed) {
      const p = articleRouteParts(candidate);
      const key = `${p.hash}/${p.idNumber}`;
      if (seen.has(key)) continue;
      seen.add(key);
      relatedArticles.push(candidate);
      if (relatedArticles.length >= 8) break;
    }
  }

  return {
    article,
    comments,
    relatedArticles,
    social
  };
};
