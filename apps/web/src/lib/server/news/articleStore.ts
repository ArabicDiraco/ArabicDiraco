import type { Client } from '@libsql/client';
import type { Article } from '@arabicdiraco/sdk';
import { articleImage, articleRouteParts, authorName, categoryName, categorySlug, type NewsItem } from '$lib/news/articleView';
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
 * Persistent on-site article store & safe full-text reader extractor.
 *
 * Indexes every CMS and RSS article under its deterministic `(hash, idNumber)` pair
 * so `/article/{hash}/{idNumber}` always resolves and keeps readers on Arabic Diraco.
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
    bodyHtml: a.bodyHtml || null,
    bodyText: (a.content || a.bodyMarkdown || '').trim() || null,
    imageUrl: articleImage(a) || null,
    authorName: authorName(a),
    categoryName: categoryName(a) || null,
    categorySlug: categorySlug(a) || null,
    publishedAtUtc: a.publishedAtUtc || new Date().toISOString(),
    fetchedAt: null
  };
}

/** Upserts a list of CMS or RSS articles into the on-site index so `/article/{hash}/{id}` always resolves. */
export async function indexArticles(items: NewsItem[]): Promise<void> {
  if (!items.length) return;
  try {
    await ensureArticleSchema();
    const db = articleDb();
    const now = new Date().toISOString();

    for (const r of items.map(recordFromItem)) {
      await db.execute({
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
      });
    }
  } catch {
    // Non-fatal: indexing failure should never break feed rendering
  }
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
}

export async function updateStoredArticleContent(
  hash: string,
  idNumber: string,
  patch: { bodyText?: string | null; imageUrl?: string | null; authorName?: string | null; summary?: string | null }
): Promise<void> {
  await ensureArticleSchema();
  const db = articleDb();
  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE site_articles
          SET body_text = COALESCE(?, body_text),
              image_url = COALESCE(NULLIF(image_url, ''), ?),
              author_name = COALESCE(?, author_name),
              summary = COALESCE(summary, ?),
              fetched_at = ?,
              updated_at = ?
          WHERE hash = ? AND id_number = ?`,
    args: [
      patch.bodyText ?? null,
      patch.imageUrl ?? null,
      patch.authorName ?? null,
      patch.summary ?? null,
      now,
      now,
      hash,
      idNumber
    ]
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

function extractHeadImage(html: string): string | undefined {
  const raw =
    extractMeta(html, 'og:image:secure_url') ||
    extractMeta(html, 'og:image') ||
    extractMeta(html, 'twitter:image:src') ||
    extractMeta(html, 'twitter:image') ||
    extractJsonLdBody(html).image;
  if (!raw) return undefined;
  const normalized = raw.startsWith('http://') ? `https://${raw.slice(7)}` : raw;
  return safeUrl(normalized, true);
}

/** Fast `<head>` fetch to resolve `og:image` for RSS items whose feed omits images (e.g. CNBC, Al Jazeera, TechCrunch). */
export async function fetchOgImage(url: string): Promise<string | undefined> {
  const safe = isSafePublicUrl(url);
  if (!safe) return undefined;
  try {
    const res = await fetch(safe.href, {
      headers: {
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(4_000)
    });
    if (!res.ok) return undefined;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('html') && !ct.includes('xml')) return undefined;
    const reader = res.body?.getReader();
    let chunked = '';
    if (reader) {
      const dec = new TextDecoder();
      while (chunked.length < 90_000) {
        const { done, value } = await reader.read();
        if (done) break;
        chunked += dec.decode(value, { stream: true });
        if (chunked.includes('</head>')) break;
      }
      void reader.cancel().catch(() => {});
    } else {
      chunked = (await res.text()).slice(0, 90_000);
    }
    return extractHeadImage(chunked);
  } catch {
    return undefined;
  }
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

// ---------- safe reader extraction for external RSS stories ----------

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

const BOILERPLATE_RE =
  /^(advertisement|subscribe|sign up|log in|read more|copyright|all rights reserved|follow us|share this|related|cookie|privacy policy|terms of|newsletter|loading\.\.\.|continue reading|view comments|more from|recommended)/i;

function cleanParagraph(raw: string): string {
  const text = decodeEntities(
    raw
      .replace(/<(script|style|noscript|svg|iframe|figure|figcaption|aside|nav|form)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
  return text;
}

function splitCleanParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 40 && !BOILERPLATE_RE.test(p));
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

function extractJsonLdBody(html: string): { body?: string; author?: string; image?: string } {
  const scripts = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of scripts) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const nodes = Array.isArray(parsed) ? parsed : parsed?.['@graph'] ? parsed['@graph'] : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const t = Array.isArray(node['@type']) ? node['@type'].join(' ') : String(node['@type'] || '');
        if (!/article|news|posting|report/i.test(t)) continue;
        const body = typeof node.articleBody === 'string' && node.articleBody.trim().length > 120 ? decodeEntities(node.articleBody).trim() : undefined;
        let author: string | undefined;
        if (typeof node.author === 'string') author = node.author.trim();
        else if (Array.isArray(node.author) && node.author[0]?.name) author = String(node.author[0].name).trim();
        else if (node.author?.name) author = String(node.author.name).trim();
        let image: string | undefined;
        if (typeof node.image === 'string') image = safeUrl(node.image, true);
        else if (Array.isArray(node.image)) {
          const first = node.image[0];
          image = safeUrl(typeof first === 'string' ? first : first?.url || '', true);
        } else if (node.image?.url) image = safeUrl(String(node.image.url), true);
        if (body || author || image) return { body, author, image };
      }
    } catch {
      /* ignore invalid json-ld */
    }
  }
  return {};
}

function paragraphsFromScope(scope: string): string[] {
  const seen = new Set<string>();
  const paragraphs: string[] = [];
  for (const m of scope.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const p = cleanParagraph(m[1]);
    if (p.length < 40 || p.length > 2500) continue;
    if (BOILERPLATE_RE.test(p)) continue;
    const key = p.toLowerCase().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    paragraphs.push(p);
    if (paragraphs.length >= 60) break;
  }
  return paragraphs;
}

function extractHtmlParagraphs(html: string): string[] {
  const stripped = html.replace(
    /<(script|style|noscript|svg|iframe|header|footer|nav|aside|form)[\s\S]*?<\/\1>/gi,
    ' '
  );

  // Score every <article> and <main> container so a small header/card <article> doesn't hide the real story body
  const structuredCandidates = [
    ...[...stripped.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)].map((m) => m[1]),
    ...[...stripped.matchAll(/<main\b[^>]*>([\s\S]*?)<\/main>/gi)].map((m) => m[1])
  ];

  let bestStructured: string[] = [];
  let bestStructuredScore = 0;
  for (const scope of structuredCandidates) {
    const ps = paragraphsFromScope(scope);
    const score = ps.reduce((sum, p) => sum + p.length, 0);
    if (score > bestStructuredScore) {
      bestStructuredScore = score;
      bestStructured = ps;
    }
  }

  if (bestStructuredScore >= 350 && bestStructured.length >= 2) {
    return bestStructured;
  }

  const bodyScope = stripped.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || stripped;
  const bodyParas = paragraphsFromScope(bodyScope);
  const bodyScore = bodyParas.reduce((sum, p) => sum + p.length, 0);
  return bodyScore > bestStructuredScore ? bodyParas : bestStructured;
}

/**
 * Fetches an external story URL on the server and extracts clean plain-text paragraphs
 * so the article reads seamlessly on Arabic Diraco without injecting raw third-party HTML.
 */
export async function fetchExternalReaderContent(url: string): Promise<{
  bodyText: string | null;
  imageUrl?: string;
  authorName?: string;
  summary?: string;
}> {
  const safe = isSafePublicUrl(url);
  if (!safe) return { bodyText: null };

  try {
    const res = await fetch(safe.href, {
      headers: {
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(8_000)
    });
    if (!res.ok) return { bodyText: null };
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('html') && !ct.includes('xml')) return { bodyText: null };

    const html = (await res.text()).slice(0, 1_800_000);
    const ld = extractJsonLdBody(html);
    const headImage = extractHeadImage(html);
    const fallbackImgMatch = html
      .match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]
      ?.match(/<img\b[^>]*\bsrc=["'](https:\/\/[^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i)?.[1];
    const fallbackImg = fallbackImgMatch ? safeUrl(fallbackImgMatch, true) : undefined;
    const ogDesc = extractMeta(html, 'og:description') || extractMeta(html, 'description');

    const htmlParas = extractHtmlParagraphs(html);
    const htmlJoined = htmlParas.join('\n\n');
    const ldParas = ld.body ? splitCleanParagraphs(ld.body) : [];
    const ldJoined = (ldParas.length ? ldParas : ld.body ? [ld.body] : []).join('\n\n');

    const bestBody = ldJoined.length > htmlJoined.length ? ldJoined : htmlJoined;

    return {
      bodyText: bestBody.length > 0 ? bestBody : null,
      imageUrl: headImage || ld.image || fallbackImg,
      authorName: ld.author,
      summary: ogDesc && ogDesc.length > 40 ? ogDesc.slice(0, 320) : undefined
    };
  } catch {
    return { bodyText: null };
  }
}

/** Converts a stored record into an `Article` object for rendering in `ArticleReader`. */
export function recordToArticle(rec: StoredArticleRecord): NewsItem {
  const wordCount = (rec.bodyText || rec.summary || '').split(/\s+/).filter(Boolean).length;
  const readingTimeMinutes = Math.max(1, Math.round(wordCount / 220));
  return {
    id: rec.articleId,
    slug: rec.cmsSlug || `${rec.hash}/${rec.idNumber}`,
    title: rec.title,
    subheadline: rec.subheadline || undefined,
    summary: rec.summary || undefined,
    bodyHtml: rec.bodyHtml || undefined,
    content: rec.bodyText || undefined,
    heroImageUrl: rec.imageUrl || undefined,
    authorId: '',
    authorName: rec.authorName || rec.sourceName || 'Arabic Diraco Newsroom',
    category: rec.categoryName
      ? { name: rec.categoryName, slug: rec.categorySlug || rec.categoryName.toLowerCase().replace(/[^a-z0-9]+/g, '-') }
      : undefined,
    categoryNames: rec.categoryName ? [rec.categoryName] : [],
    readingTimeMinutes,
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
