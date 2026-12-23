import type { Article, ArticleComment, ArabicDiracoClient } from '@arabicdiraco/sdk';
import { articleRouteParts, type NewsItem } from '$lib/news/articleView';
import { afterResponse, readShared, writeShared } from '$lib/server/shared';
import {
  fetchExternalReaderContent,
  getStoredArticle,
  indexArticles,
  recordFromItem,
  recordToArticle,
  updateStoredArticleContent,
  type StoredArticleRecord
} from './articleStore';
import { getFeedNews, PROPERTY_SOURCES } from './rss';

/**
 * The story behind `/article/{hash}/{id}`. It is looked for in this server's own store, then in the storage all copies
 * of the server share, then in today's feeds. A story someone opened is put in the shared storage, so a link that was
 * passed on keeps working after the publisher's feed has dropped the story.
 */
const ARCHIVE = 'news';
const RETRY_MS = 10 * 60_000;

const archiveKey = (hash: string, idNumber: string) => `story/${hash}/${idNumber}`;
/** What this copy of the server already put there. */
const kept = new Set<string>();

function keep(record: StoredArticleRecord): void {
  const key = archiveKey(record.hash, record.idNumber);
  if (kept.has(key)) return;
  if (kept.size > 5_000) kept.clear();
  afterResponse(writeShared(ARCHIVE, key, record).then((done) => done && kept.add(key)));
}

async function find(hash: string, idNumber: string, api: ArabicDiracoClient): Promise<StoredArticleRecord | null> {
  const stored = await getStoredArticle(hash, idNumber);
  if (stored) return stored;

  const archived = await readShared<StoredArticleRecord>(ARCHIVE, archiveKey(hash, idNumber));
  if (archived?.title && archived.hash === hash) return archived;

  const [feed, property, own] = await Promise.all([
    getFeedNews().catch(() => [] as NewsItem[]),
    getFeedNews({}, PROPERTY_SOURCES).catch(() => [] as NewsItem[]),
    api.getNews({ page: 1, pageSize: 100 }).catch(() => ({ items: [] as Article[] }))
  ]);
  const match = [...(own.items ?? []), ...feed, ...property].find((a) => {
    const parts = articleRouteParts(a);
    return parts.hash === hash && parts.idNumber === idNumber;
  });
  if (!match) return null;
  await indexArticles([match]);
  return recordFromItem(match);
}

/** The text and photo of an outside story, fetched from the publisher once when the feed left them out. */
async function complete(record: StoredArticleRecord): Promise<StoredArticleRecord> {
  const enough = !!record.bodyText && record.bodyText.length >= 350 && !!record.imageUrl;
  const triedLately = !!record.fetchedAt && Date.now() - Date.parse(record.fetchedAt) < RETRY_MS;
  if (enough || triedLately || !record.externalUrl) return record;

  const found = await fetchExternalReaderContent(record.externalUrl);
  // Some publishers answer with less than their own feed has.
  const bodyText = (found.bodyText ?? '').length > (record.bodyText ?? '').length ? found.bodyText : record.bodyText;
  await updateStoredArticleContent(record.hash, record.idNumber, { ...found, bodyText }).catch(() => undefined);
  kept.delete(archiveKey(record.hash, record.idNumber));
  return {
    ...record,
    bodyText,
    imageUrl: record.imageUrl || found.imageUrl || null,
    authorName: found.authorName || record.authorName,
    summary: record.summary || found.summary || null,
    fetchedAt: new Date().toISOString()
  };
}

export async function loadStory(
  hash: string,
  idNumber: string,
  api: ArabicDiracoClient
): Promise<{ article: NewsItem; comments: ArticleComment[] } | null> {
  const found = await find(hash, idNumber, api);
  if (!found) return null;

  if (found.sourceType === 'cms') {
    const full = await api.getArticleBySlugOrId(found.cmsSlug || found.articleId).catch(() => null);
    if (full) return { article: full, comments: await api.getComments(full.id, 'Article').catch(() => []) };
  }
  const record = await complete(found);
  keep(record);
  return { article: recordToArticle(record), comments: [] };
}
