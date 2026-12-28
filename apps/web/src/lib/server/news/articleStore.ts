import { createHash } from 'node:crypto';
import type { Client, InStatement } from '@libsql/client';
import type { Article } from '@arabicdiraco/sdk';
import { articleImage, articleRouteParts, authorName, categoryName, categorySlug, type NewsItem } from '$lib/news/articleView';
import { excerpt } from '$lib/news/excerpt';
import { cacheDb } from '$lib/server/localDb';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', euro: '€', pound: '£'
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? m;
  });
}

function safeUrl(raw: string, httpsOnly = false): string | undefined {
  try {
    const u = new URL(decodeEntities(raw).trim());
    if (u.protocol === 'https:') return u.href;
    if (u.protocol === 'http:' && !httpsOnly) return u.href;
  } catch {
    /* not a url */
  }
  return undefined;
}

/**
 * Every story of ours and of the feeds under its own `(hash, idNumber)`, so `/article/{hash}/{idNumber}` is always found.
 * Of a story by another publisher it holds the headline, the summary, a short beginning and the link, never the whole text.
 */

export interface StoredArticleRecord {
  hash: string;
  idNumber: string;
  sourceType: 'rss' | 'cms';
  articleId: string;
  cmsSlug: string | null;
  externalUrl: string | null;
  sourceName: string | null;
  title: string;
  subheadline: string | null;
  summary: string | null;
  bodyHtml: string | null;
  bodyText: string | null;
  imageUrl: string | null;
  authorName: string | null;
  categoryName: string | null;
  categorySlug: string | null;
  publishedAtUtc: string;
  fetchedAt: string | null;
}

let schemaReady: Promise<void> | null = null;

function articleDb(): Client {
  return cacheDb('social.db');
}

async function ensureArticleSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = articleDb();
      await db.executeMultiple(`
        CREATE TABLE IF NOT EXISTS site_articles (
          hash TEXT NOT NULL,
          id_number TEXT NOT NULL,
          source_type TEXT NOT NULL,
          article_id TEXT NOT NULL,
          cms_slug TEXT,
          external_url TEXT,
          source_name TEXT,
          title TEXT NOT NULL,
          subheadline TEXT,
          summary TEXT,
          body_html TEXT,
          body_text TEXT,
          image_url TEXT,
          author_name TEXT,
          category_name TEXT,
          category_slug TEXT,
          published_at TEXT NOT NULL,
          fetched_at TEXT,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (hash, id_number)
        );
        CREATE INDEX IF NOT EXISTS idx_site_articles_published ON site_articles (published_at DESC);
      `);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
}

/** A story from the CMS or a feed, the way it is stored. */
export function recordFromItem(a: NewsItem): StoredArticleRecord {
  const { hash, idNumber } = articleRouteParts(a);
  const text = (a.content || a.bodyMarkdown || '').trim();
  return {
    hash,
    idNumber,
    sourceType: a.externalUrl ? 'rss' : 'cms',
    articleId: a.id || `${hash}-${idNumber}`,
    cmsSlug: a.slug || null,
    externalUrl: a.externalUrl || null,
    sourceName: a.sourceName || null,
    title: a.title,
    subheadline: a.subheadline || null,
    summary: a.summary || null,
    bodyHtml: a.externalUrl ? null : a.bodyHtml || null,
    bodyText: (a.externalUrl ? excerpt(text) : text) || null,
    imageUrl: articleImage(a) || null,
    authorName: a.byline || authorName(a),
    categoryName: categoryName(a) || null,
    categorySlug: categorySlug(a) || null,
    publishedAtUtc: a.publishedAtUtc || new Date().toISOString(),
    fetchedAt: null
  };
}

/** What this server has stored, as it was then. Every news page hands over hundreds of stories, and few of them are new. */
const storedAs = new Map<string, string>();
const MAX_KNOWN = 5_000;
const BATCH = 50;
const keyOf = (r: { hash: string; idNumber: string }) => `${r.hash}/${r.idNumber}`;

/** Upserts a list of CMS or RSS articles into the on-site index so `/article/{hash}/{id}` always resolves. */
export async function indexArticles(items: NewsItem[]): Promise<void> {
  const changed = items
    .map(recordFromItem)
    .map((record) => ({ record, print: createHash('sha1').update(JSON.stringify(record)).digest('base64') }))
    .filter(({ record, print }) => storedAs.get(keyOf(record)) !== print);
  if (!changed.length) return;
  try {
    await ensureArticleSchema();
    const db = articleDb();
    const now = new Date().toISOString();
    if (storedAs.size > MAX_KNOWN) storedAs.clear();

    for (let i = 0; i < changed.length; i += BATCH) {
      const part = changed.slice(i, i + BATCH);
      await db.batch(part.map(({ record }) => upsert(record, now)), 'write');
      for (const { record, print } of part) storedAs.set(keyOf(record), print);
    }
  } catch {
    // Non-fatal: indexing failure should never break feed rendering
  }
}

function upsert(r: StoredArticleRecord, now: string): InStatement {
  return {
    sql: `INSERT INTO site_articles (
            hash, id_number, source_type, article_id, cms_slug, external_url, source_name,
            title, subheadline, summary, body_html, body_text, image_url, author_name,
            category_name, category_slug, published_at, fetched_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
          ON CONFLICT (hash, id_number) DO UPDATE SET
            title = excluded.title,
            subheadline = COALESCE(excluded.subheadline, site_articles.subheadline),
            summary = COALESCE(excluded.summary, site_articles.summary),
            body_html = COALESCE(excluded.body_html, site_articles.body_html),
            body_text = CASE
              WHEN excluded.source_type = 'rss' THEN excluded.body_text
              WHEN site_articles.body_text IS NOT NULL AND length(site_articles.body_text) > length(COALESCE(excluded.body_text, ''))
              THEN site_articles.body_text
              ELSE COALESCE(excluded.body_text, site_articles.body_text)
            END,
            image_url = COALESCE(NULLIF(site_articles.image_url, ''), excluded.image_url),
            author_name = COALESCE(site_articles.author_name, excluded.author_name),
            category_name = COALESCE(excluded.category_name, site_articles.category_name),
            category_slug = COALESCE(excluded.category_slug, site_articles.category_slug),
            updated_at = excluded.updated_at`,
    args: [
      r.hash,
      r.idNumber,
      r.sourceType,
      r.articleId,
      r.cmsSlug,
      r.externalUrl,
      r.sourceName,
      r.title,
      r.subheadline,
      r.summary,
      r.bodyHtml,
      r.bodyText,
      r.imageUrl,
      r.authorName,
      r.categoryName,
      r.categorySlug,
      r.publishedAtUtc,
      now
    ]
  };
}

function rowToRecord(row: Record<string, unknown>): StoredArticleRecord {
  return {
    hash: String(row.hash),
    idNumber: String(row.id_number),
    sourceType: row.source_type === 'cms' ? 'cms' : 'rss',
    articleId: String(row.article_id),
    cmsSlug: row.cms_slug ? String(row.cms_slug) : null,
    externalUrl: row.external_url ? String(row.external_url) : null,
    sourceName: row.source_name ? String(row.source_name) : null,
    title: String(row.title),
    subheadline: row.subheadline ? String(row.subheadline) : null,
    summary: row.summary ? String(row.summary) : null,
    bodyHtml: row.body_html ? String(row.body_html) : null,
    bodyText: row.body_text ? String(row.body_text) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    authorName: row.author_name ? String(row.author_name) : null,
    categoryName: row.category_name ? String(row.category_name) : null,
    categorySlug: row.category_slug ? String(row.category_slug) : null,
    publishedAtUtc: String(row.published_at),
    fetchedAt: row.fetched_at ? String(row.fetched_at) : null
  };
}

/** Null when the story isn't stored, and also when the store can't be reached: the page then looks further. */
export async function getStoredArticle(hash: string, idNumber: string): Promise<StoredArticleRecord | null> {
  try {
    await ensureArticleSchema();
    const res = await articleDb().execute({
      sql: 'SELECT * FROM site_articles WHERE hash = ? AND id_number = ? LIMIT 1',
      args: [hash, idNumber]
    });
    const row = res.rows[0] as unknown as Record<string, unknown> | undefined;
    return row ? rowToRecord(row) : null;
  } catch (err) {
    console.error(`Stored stories could not be read: ${(err as Error).message}`);
    return null;
  }
}

/** Known stories by their article id; unknown ones are left out. */
export async function getStoredArticlesById(ids: string[]): Promise<Map<string, StoredArticleRecord>> {
  if (!ids.length) return new Map();
  await ensureArticleSchema();
  const res = await articleDb().execute({
    sql: `SELECT * FROM site_articles WHERE article_id IN (${ids.map(() => '?').join(', ')})`,
    args: ids
  });
  return new Map(res.rows.map((row) => rowToRecord(row as unknown as Record<string, unknown>)).map((r) => [r.articleId, r]));
}

export async function deleteStoredArticle(hash: string, idNumber: string): Promise<void> {
  await ensureArticleSchema();
  const db = articleDb();
  await db.execute({
    sql: 'DELETE FROM site_articles WHERE hash = ? AND id_number = ?',
    args: [hash, idNumber]
  });
  storedAs.delete(keyOf({ hash, idNumber }));
}

/** What a story's own page told us that its feed left out. */
export async function updateStoredArticle(
  hash: string,
  idNumber: string,
  found: { imageUrl?: string | null; authorName?: string | null; summary?: string | null }
): Promise<void> {
  await ensureArticleSchema();
  const now = new Date().toISOString();
  await articleDb().execute({
    sql: `UPDATE site_articles
          SET image_url = COALESCE(NULLIF(image_url, ''), ?),
              author_name = COALESCE(?, author_name),
              summary = COALESCE(summary, ?),
              fetched_at = ?,
              updated_at = ?
          WHERE hash = ? AND id_number = ?`,
    args: [found.imageUrl ?? null, found.authorName ?? null, found.summary ?? null, now, now, hash, idNumber]
  });
}

export async function getStoredImages(
  keys: Array<{ hash: string; idNumber: string }>
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!keys.length) return out;
  try {
    await ensureArticleSchema();
    const db = articleDb();
    const hashes = [...new Set(keys.map((k) => k.hash))];
    const placeholders = hashes.map(() => '?').join(', ');
    const res = await db.execute({
      sql: `SELECT hash, id_number, image_url FROM site_articles WHERE hash IN (${placeholders}) AND image_url IS NOT NULL AND image_url != ''`,
      args: hashes
    });
    for (const r of res.rows) {
      const row = r as unknown as Record<string, unknown>;
      const url = String(row.image_url || '').trim();
      if (url) out.set(`${row.hash}:${row.id_number}`, url);
    }
  } catch {
    /* non-fatal */
  }
  return out;
}

const imageAttemptedAt = new Map<string, number>();
const IMAGE_RETRY_MS = 30 * 60_000;

/** The top of a publisher's page, up to `</head>`: the part that is made for links and previews. */
async function fetchHead(url: string): Promise<string | null> {
  const safe = isSafePublicUrl(url);
  if (!safe) return null;
  try {
    const res = await fetch(safe.href, {
      headers: { accept: 'text/html,application/xhtml+xml;q=0.9', 'accept-language': 'en', 'user-agent': 'Mozilla/5.0 (compatible; NewsReader/1.0)' },
      redirect: 'follow',
      signal: AbortSignal.timeout(4_000)
    });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !res.body || !/html|xml/.test(type)) return null;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let head = '';
    while (head.length < 200_000 && !head.includes('</head>')) {
      const { done, value } = await reader.read();
      if (done) break;
      head += decoder.decode(value, { stream: true });
    }
    void reader.cancel().catch(() => {});
    return head.split('</head>')[0];
  } catch {
    return null;
  }
}

function headImage(head: string): string | undefined {
  const raw =
    extractMeta(head, 'og:image:secure_url') ||
    extractMeta(head, 'og:image') ||
    extractMeta(head, 'twitter:image:src') ||
    extractMeta(head, 'twitter:image') ||
    fromJsonLd(head).image;
  if (!raw) return undefined;
  return safeUrl(raw.startsWith('http://') ? `https://${raw.slice(7)}` : raw, true);
}

/** The picture of a story whose feed has none (for example CNBC, Al Jazeera and TechCrunch). */
export async function fetchOgImage(url: string): Promise<string | undefined> {
  const head = await fetchHead(url);
  return head ? headImage(head) : undefined;
}

/** The picture, the writer and the description a publisher gives for links to its story. */
export async function fetchStoryCard(url: string): Promise<{ imageUrl?: string; authorName?: string; summary?: string }> {
  const head = await fetchHead(url);
  if (!head) return {};
  const description = extractMeta(head, 'og:description') || extractMeta(head, 'description');
  return {
    imageUrl: headImage(head),
    authorName: fromJsonLd(head).author,
    summary: description && description.length > 40 ? excerpt(description, 320) : undefined
  };
}

/** Hydrates cached `og:image`s from DB and resolves missing photos for the newest feed items. */
export async function enrichMissingImages(items: NewsItem[], maxFetch = 16): Promise<NewsItem[]> {
  if (!items.length) return items;
  const keys = items.map((a) => articleRouteParts(a));
  const cachedImgs = await getStoredImages(keys);

  const missingIdx: number[] = [];
  const now = Date.now();
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    if (a.heroImageUrl || a.coverImageUrl) continue;
    const k = `${keys[i].hash}:${keys[i].idNumber}`;
    const stored = cachedImgs.get(k);
    if (stored) {
      a.heroImageUrl = stored;
      continue;
    }
    if (a.externalUrl && missingIdx.length < maxFetch) {
      const prev = imageAttemptedAt.get(k) ?? 0;
      if (now - prev > IMAGE_RETRY_MS) {
        imageAttemptedAt.set(k, now);
        missingIdx.push(i);
      }
    }
  }

  if (missingIdx.length > 0) {
    await Promise.allSettled(
      missingIdx.map(async (i) => {
        const a = items[i];
        if (!a.externalUrl) return;
        const img = await fetchOgImage(a.externalUrl);
        if (img) a.heroImageUrl = img;
      })
    );
  }
  return items;
}

// ---------- reading a publisher's page ----------

const PRIVATE_HOST =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[::1\]|172\.(1[6-9]|2\d|3[01])\.)/i;

function isSafePublicUrl(raw: string): URL | null {
  const checked = safeUrl(raw);
  if (!checked) return null;
  try {
    const u = new URL(checked);
    if (PRIVATE_HOST.test(u.hostname) || !u.hostname.includes('.')) return null;
    return u;
  } catch {
    return null;
  }
}

function extractMeta(html: string, key: string): string | undefined {
  const re = new RegExp(
    `<meta\\b[^>]*(?:property|name)=["']${key}["'][^>]*content=["']([^"']+)["']|<meta\\b[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["']${key}["']`,
    'i'
  );
  const m = html.match(re);
  const val = m?.[1] || m?.[2];
  return val ? decodeEntities(val).trim() : undefined;
}

function fromJsonLd(html: string): { author?: string; image?: string } {
  const scripts = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of scripts) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const nodes = Array.isArray(parsed) ? parsed : parsed?.['@graph'] ? parsed['@graph'] : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const t = Array.isArray(node['@type']) ? node['@type'].join(' ') : String(node['@type'] || '');
        if (!/article|news|posting|report/i.test(t)) continue;
        const writer = Array.isArray(node.author) ? node.author[0] : node.author;
        const name = typeof writer === 'string' ? writer : writer?.name;
        const author = typeof name === 'string' && name.trim() && name.length <= 80 && !/https?:/i.test(name) ? decodeEntities(name).trim() : undefined;
        const first = Array.isArray(node.image) ? node.image[0] : node.image;
        const image = safeUrl(typeof first === 'string' ? first : String(first?.url ?? ''), true);
        if (author || image) return { author, image };
      }
    } catch {
      /* ignore invalid json-ld */
    }
  }
  return {};
}

/** Converts a stored record into an `Article` object for rendering in `ArticleReader`. */
export function recordToArticle(rec: StoredArticleRecord): NewsItem {
  const outside = !!rec.externalUrl;
  const wordCount = (rec.bodyText || rec.summary || '').split(/\s+/).filter(Boolean).length;
  return {
    id: rec.articleId,
    slug: rec.cmsSlug || `${rec.hash}/${rec.idNumber}`,
    title: rec.title,
    subheadline: rec.subheadline || undefined,
    summary: rec.summary || undefined,
    bodyHtml: (!outside && rec.bodyHtml) || undefined,
    content: (outside ? excerpt(rec.bodyText) : rec.bodyText) || undefined,
    heroImageUrl: rec.imageUrl || undefined,
    authorId: '',
    authorName: rec.authorName || rec.sourceName || 'Arabic Diraco Newsroom',
    category: rec.categoryName
      ? { name: rec.categoryName, slug: rec.categorySlug || rec.categoryName.toLowerCase().replace(/[^a-z0-9]+/g, '-') }
      : undefined,
    categoryNames: rec.categoryName ? [rec.categoryName] : [],
    // How long an outside story is, only its publisher knows.
    readingTimeMinutes: outside ? undefined : Math.max(1, Math.round(wordCount / 220)),
    isBreakingNews: false,
    isFeatured: false,
    accessTier: 'Free' as Article['accessTier'],
    viewCount: 0,
    likeCount: 0,
    commentCount: 0,
    shareCount: 0,
    publishedAtUtc: rec.publishedAtUtc,
    externalUrl: rec.externalUrl || undefined,
    sourceName: rec.sourceName || undefined
  };
}
