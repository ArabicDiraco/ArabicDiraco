/**
 * Outside news from RSS feeds (the same sources the Investments app uses), turned into
 * Article-shaped items so the news pages can mix them with our own stories.
 * Feeds are fetched on the server only, cached for a while, and every value is cleaned:
 * no markup survives, and only http(s) links and https images are kept.
 */
import type { Article } from '@arabicdiraco/sdk';
import { cached } from '$lib/server/markets/cache';
import type { NewsItem } from '$lib/news/articleView';
import { enrichMissingImages, indexArticles } from '$lib/server/news/articleStore';

export interface FeedSource {
  name: string;
  url: string;
  /** Site news section the stories go to. */
  section: 'world' | 'business' | 'technology' | 'science' | 'culture' | 'opinion';
}

export const FEED_SOURCES: FeedSource[] = [
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', section: 'world' },
  { name: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', section: 'business' },
  { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', section: 'world' },
  { name: 'TechCrunch', url: 'https://techcrunch.com/feed/', section: 'technology' },
  { name: 'CNBC', url: 'https://www.cnbc.com/id/15839069/device/rss/rss.html', section: 'business' },
  { name: 'CNBC', url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html', section: 'world' },
  { name: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', section: 'business' },
  { name: 'Cointelegraph', url: 'https://cointelegraph.com/rss', section: 'business' },
  { name: 'Decrypt', url: 'https://decrypt.co/feed', section: 'technology' }
];

const SECTION_NAMES: Record<FeedSource['section'], string> = {
  world: 'World',
  business: 'Business',
  technology: 'Technology',
  science: 'Science',
  culture: 'Culture',
  opinion: 'Opinion'
};

const FEED_TTL = 10 * 60_000;
const MAX_BYTES = 2_000_000;
const PER_FEED = 25;
const MAX_AGE_MS = 7 * 24 * 3_600_000;

// ---------- parsing ----------

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', euro: '€', pound: '£'
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

function unwrapCdata(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

/** Plain text from a feed field that may hold escaped or CDATA-wrapped HTML. */
export function plainText(raw: string): string {
  let s = unwrapCdata(raw);
  // escaped HTML (&lt;p&gt;) becomes markup first, then all markup goes
  s = decodeEntities(s);
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ');
  s = decodeEntities(s);
  return s.replace(/\s+/g, ' ').trim();
}

function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1].trim() : '';
}

function attr(el: string, name: string): string {
  const m = el.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i'));
  return m ? decodeEntities(m[1]).trim() : '';
}

export function safeUrl(raw: string, httpsOnly = false): string | undefined {
  try {
    const u = new URL(decodeEntities(unwrapCdata(raw)).trim());
    if (u.protocol === 'https:') return u.href;
    if (u.protocol === 'http:' && !httpsOnly) return u.href;
  } catch {
    /* not a url */
  }
  return undefined;
}

function imageOf(item: string): string | undefined {
  const candidates: string[] = [];
  for (const m of item.matchAll(/<media:(?:content|thumbnail)\b[^>]*>/gi)) {
    const medium = attr(m[0], 'medium');
    const type = attr(m[0], 'type');
    if (!medium || medium === 'image' || type.startsWith('image/')) candidates.push(attr(m[0], 'url'));
  }
  for (const m of item.matchAll(/<enclosure\b[^>]*>/gi)) {
    if (attr(m[0], 'type').startsWith('image/')) candidates.push(attr(m[0], 'url'));
  }
  const html = decodeEntities(unwrapCdata(tag(item, 'content:encoded') + ' ' + tag(item, 'description')));
  const img = html.match(/<img\b[^>]*>/i);
  if (img) candidates.push(attr(img[0], 'src'));
  for (const c of candidates) {
    const u = c && safeUrl(c, true);
    if (u) {
      // BBC RSS thumbnails often default to 240px wide; request 976px HD variant for crisp cards
      return u.replace(/^(https:\/\/ichef\.bbci\.co\.uk\/ace\/standard\/)240\//i, '$1976/');
    }
  }
  return undefined;
}

export interface RawItem {
  title: string;
  link: string;
  summary: string;
  content?: string;
  published: string;
  image?: string;
}

function extractFeedParagraphs(raw: string): string | undefined {
  if (!raw) return undefined;
  let s = decodeEntities(unwrapCdata(raw));
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ');
  s = s.replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n\n').replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<[^>]*>/g, ' ');
  s = decodeEntities(s);
  const paras = s
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 0);
  const joined = paras.join('\n\n').trim();
  return joined || undefined;
}

/** Items of an RSS 2.0 or Atom document. Bad items are skipped, never thrown. */
export function parseFeed(xml: string): RawItem[] {
  const blocks = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((m) => m[0]);
  const atom = blocks.length === 0;
  if (atom) blocks.push(...[...xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)].map((m) => m[0]));

  const out: RawItem[] = [];
  for (const b of blocks) {
    const title = plainText(tag(b, 'title'));
    let linkRaw = tag(b, 'link');
    if (atom || !linkRaw) {
      const links = [...b.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
      const alt = links.find((l) => !attr(l, 'rel') || attr(l, 'rel') === 'alternate');
      linkRaw = alt ? attr(alt, 'href') : linkRaw;
    }
    if (!linkRaw) {
      const guid = b.match(/<guid\b[^>]*>([\s\S]*?)<\/guid>/i);
      if (guid && !/isPermaLink\s*=\s*["']false/i.test(guid[0])) linkRaw = guid[1];
    }
    const link = linkRaw ? safeUrl(linkRaw) : undefined;
    const when = tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date');
    const date = new Date(plainText(when));
    if (!title || !link || Number.isNaN(date.getTime())) continue;
    const rawBody = tag(b, 'content:encoded') || tag(b, 'content') || tag(b, 'description') || tag(b, 'summary');
    const content = extractFeedParagraphs(rawBody);
    let summary = plainText(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content'));
    if (summary.length > 280) summary = summary.slice(0, 277).replace(/\s+\S*$/, '') + '…';
    out.push({ title: title.slice(0, 300), link, summary, content, published: date.toISOString(), image: imageOf(b) });
  }
  return out;
}

// ---------- fetching ----------

function hashId(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export function toArticle(item: RawItem, source: FeedSource): NewsItem {
  const section = SECTION_NAMES[source.section];
  return {
    id: `rss-${hashId(item.link)}`,
    slug: '',
    title: item.title,
    summary: item.summary || undefined,
    content: item.content || undefined,
    heroImageUrl: item.image,
    authorId: '',
    authorName: source.name,
    category: { name: section, slug: source.section },
    categoryNames: [section],
    isBreakingNews: false,
    isFeatured: false,
    accessTier: 'Free' as Article['accessTier'],
    viewCount: 0,
    likeCount: 0,
    commentCount: 0,
    shareCount: 0,
    publishedAtUtc: item.published,
    externalUrl: item.link,
    sourceName: source.name
  };
}

async function loadFeed(source: FeedSource): Promise<NewsItem[]> {
  return cached(`rss:${source.url}`, FEED_TTL, async () => {
    const res = await fetch(source.url, {
      headers: { accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8', 'user-agent': 'Mozilla/5.0 (compatible; NewsReader/1.0)' },
      signal: AbortSignal.timeout(8_000)
    });
    if (!res.ok) throw new Error(`feed ${res.status}`);
    const len = Number(res.headers.get('content-length') || 0);
    if (len > MAX_BYTES) throw new Error('feed too large');
    const text = (await res.text()).slice(0, MAX_BYTES);
    return parseFeed(text)
      .slice(0, PER_FEED)
      .map((i) => toArticle(i, source));
  });
}

export interface FeedFilter {
  category?: string;
  query?: string;
}

/** All outside stories, newest first, one per link, optionally for one section or matching a search. */
export async function getFeedNews(filter: FeedFilter = {}, sources = FEED_SOURCES): Promise<NewsItem[]> {
  const chosen = filter.category ? sources.filter((s) => s.section === filter.category) : sources;
  const lists = await Promise.all(chosen.map((s) => loadFeed(s).catch(() => [] as NewsItem[])));
  const cutoff = Date.now() - MAX_AGE_MS;
  const seen = new Set<string>();
  const titles = new Set<string>();
  const q = filter.query?.toLowerCase();
  const out: NewsItem[] = [];
  for (const a of lists.flat().sort(byDate)) {
    const titleKey = a.title.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (seen.has(a.id) || titles.has(titleKey)) continue;
    if (Date.parse(a.publishedAtUtc) < cutoff) continue;
    if (q && !`${a.title} ${a.summary ?? ''} ${a.sourceName}`.toLowerCase().includes(q)) continue;
    seen.add(a.id);
    titles.add(titleKey);
    out.push(a);
  }
  await enrichMissingImages(out, 16);
  void indexArticles(out);
  return out;
}

export function byDate(a: Article, b: Article): number {
  return (Date.parse(b.publishedAtUtc) || 0) - (Date.parse(a.publishedAtUtc) || 0);
}

/**
 * One page of our stories and outside stories together, by date.
 * `loadOwn(n)` returns the newest n of our stories and how many there are in all.
 */
export async function mixedPage(
  loadOwn: (count: number) => Promise<{ items: Article[]; totalCount: number }>,
  feed: NewsItem[],
  page: number,
  pageSize: number,
  maxOwn = 100
): Promise<{ items: NewsItem[]; totalCount: number }> {
  const want = Math.min(page * pageSize, maxOwn);
  const own = await loadOwn(want).catch(() => ({ items: [] as Article[], totalCount: 0 }));
  const all: NewsItem[] = [...own.items, ...feed].sort(byDate);
  void indexArticles(own.items);
  const start = (page - 1) * pageSize;
  return { items: all.slice(start, start + pageSize), totalCount: Math.min(own.totalCount, maxOwn) + feed.length };
}
