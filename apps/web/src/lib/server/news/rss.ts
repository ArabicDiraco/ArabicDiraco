/**
 * Outside news from RSS feeds (the same sources the Investments app uses) and from Massive, turned into
 * Article-shaped items so the news pages can mix them with our own stories.
 * Feeds are fetched on the server only, cached for a while, and every value is cleaned:
 * no markup survives, and only http(s) links and https images are kept.
 */
import type { Article } from '@arabicdiraco/sdk';
import { cachedForAll } from '$lib/server/markets/cache';
import { getProviderNews, stocksAvailable, type ProviderStory } from '$lib/server/markets/stocks';
import { ARABIC, categorySlug, langOf, type NewsItem } from '$lib/news/articleView';
import { excerpt } from '$lib/news/excerpt';
import { matches, norm } from '$lib/search/types';
import { enrichMissingImages, indexArticles } from '$lib/server/news/articleStore';

export interface FeedSource {
  name: string;
  url: string;
  /** Where people read it. */
  site?: string;
  /** Site news section the stories go to. */
  section: 'world' | 'business' | 'technology' | 'science' | 'culture' | 'opinion' | typeof ARABIC;
  /** How many days a story stays, for publishers that don't write every day. */
  days?: number;
}

export const FEED_SOURCES: FeedSource[] = [
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', site: 'https://www.bbc.com/news', section: 'world' },
  { name: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', site: 'https://www.bbc.com/business', section: 'business' },
  { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', site: 'https://www.aljazeera.com', section: 'world' },
  { name: 'TechCrunch', url: 'https://techcrunch.com/feed/', site: 'https://techcrunch.com', section: 'technology' },
  { name: 'CNBC', url: 'https://www.cnbc.com/id/15839069/device/rss/rss.html', site: 'https://www.cnbc.com', section: 'business' },
  { name: 'CNBC', url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html', site: 'https://www.cnbc.com', section: 'world' },
  { name: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', site: 'https://www.coindesk.com', section: 'business' },
  { name: 'Cointelegraph', url: 'https://cointelegraph.com/rss', site: 'https://cointelegraph.com', section: 'business' },
  { name: 'Decrypt', url: 'https://decrypt.co/feed', site: 'https://decrypt.co', section: 'technology' },
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', site: 'https://www.bbc.com/news', section: 'science' },
  { name: 'NASA', url: 'https://www.nasa.gov/news-release/feed/', site: 'https://www.nasa.gov', section: 'science', days: 21 },
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', site: 'https://www.bbc.com/news', section: 'culture' },
  // These two let everyone pass on what they write (Creative Commons).
  { name: 'Global Voices', url: 'https://globalvoices.org/-/topics/arts-culture/feed/', site: 'https://globalvoices.org', section: 'culture', days: 45 },
  { name: 'The Conversation', url: 'https://theconversation.com/uk/home-page/articles.atom', site: 'https://theconversation.com', section: 'opinion', days: 21 }
];

/** News in Arabic, only on its own page and in a search with Arabic words. */
export const ARABIC_SOURCES: FeedSource[] = [
  { name: 'BBC News عربي', url: 'https://feeds.bbci.co.uk/arabic/rss.xml', site: 'https://www.bbc.com/arabic', section: ARABIC },
  { name: 'الجزيرة نت', url: 'https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9', site: 'https://www.aljazeera.net', section: ARABIC },
  { name: 'أخبار الأمم المتحدة', url: 'https://news.un.org/feed/subscribe/ar/news/all/rss.xml', site: 'https://news.un.org/ar', section: ARABIC, days: 14 },
  { name: 'Global Voices', url: 'https://ar.globalvoices.org/feed/', site: 'https://ar.globalvoices.org', section: ARABIC, days: 45 }
];

/** Only for the news about homes on /homenet/news; the news pages don't mix these in. */
export const PROPERTY_SOURCES: FeedSource[] = [
  { name: 'CNBC', url: 'https://www.cnbc.com/id/10000115/device/rss/rss.html', section: 'business' }
];

const SECTION_NAMES: Record<FeedSource['section'], string> = {
  world: 'World',
  business: 'Business',
  technology: 'Technology',
  science: 'Science',
  culture: 'Culture',
  opinion: 'Analysis',
  arabic: 'بالعربية'
};

const FEED_TTL = 10 * 60_000;
const MAX_BYTES = 2_000_000;
const PER_FEED = 25;
const DAY_MS = 24 * 3_600_000;
const MAX_AGE_DAYS = 7;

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

export function unwrapCdata(s: string): string {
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

export function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1].trim() : '';
}

export function attr(el: string, name: string): string {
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
      return u.replace(/^(https:\/\/ichef\.bbci\.co\.uk\/ace\/standard\/)240\//i, '$1976/').replace(/^(https:\/\/ichef\.bbci\.co\.uk\/ace\/ws\/)240\//i, '$1800/');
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
  author?: string;
}

/** A person's name, without the address some feeds put in, `desk@paper.com (Lena Haddad)`,
 *  or the paper's own name, `The Paper by Lena Haddad`. */
export function bylineOf(raw: string): string | undefined {
  const text = plainText(raw);
  let name = (text.match(/^\S+@\S+\s+\(([^)]+)\)$/)?.[1] ?? text).replace(/^(.{1,40} )?by /i, '').trim();
  // "Lena Haddad, Professor of History, University of Leeds": only who it is.
  if (name.length > 40 && name.indexOf(',') > 3) name = name.slice(0, name.indexOf(','));
  return name && name.length <= 80 && !/@|https?:|not specified|unknown/i.test(name) ? name : undefined;
}

/** Text from a feed field, with its paragraphs. */
export function extractFeedParagraphs(raw: string): string | undefined {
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
    out.push({ title: title.slice(0, 300), link, summary, content, published: date.toISOString(), image: imageOf(b), author: bylineOf(tag(b, 'dc:creator') || tag(tag(b, 'author'), 'name') || tag(b, 'author')) });
  }
  return out;
}

// ---------- fetching ----------

export function hashId(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** Al Jazeera has one feed for everything; its addresses say what a story is about. */
const AL_JAZEERA: Record<string, FeedSource['section']> = { economy: 'business', opinions: 'opinion' };
const firstPart = (link: string) => new URL(link).pathname.split('/')[1];

export function toArticle(item: RawItem, source: FeedSource): NewsItem {
  const slug = (source.name === 'Al Jazeera' && AL_JAZEERA[firstPart(item.link)]) || source.section;
  const section = SECTION_NAMES[slug];
  return {
    id: `rss-${hashId(item.link)}`,
    slug: '',
    title: item.title,
    summary: item.summary || undefined,
    content: excerpt(item.content) || undefined,
    heroImageUrl: item.image,
    authorId: '',
    authorName: source.name,
    category: { name: section, slug },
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
    sourceName: source.name,
    byline: item.author && item.author.toLowerCase() !== source.name.toLowerCase() ? item.author : undefined
  };
}

/** A publisher that doesn't answer is left alone for a while, or every visitor waits for it. */
const restUntil = new Map<string, number>();
const REST_MS = 5 * 60_000;

async function loadFeed(source: FeedSource): Promise<NewsItem[]> {
  if ((restUntil.get(source.url) ?? 0) > Date.now()) return [];
  try {
    const items = await cachedForAll(`rss:${source.url}`, FEED_TTL, async () => {
      const res = await fetch(source.url, {
        headers: { accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8', 'user-agent': 'Mozilla/5.0 (compatible; NewsReader/1.0)' },
        signal: AbortSignal.timeout(6_000)
      });
      if (!res.ok) throw new Error(`feed ${res.status}`);
      const len = Number(res.headers.get('content-length') || 0);
      if (len > MAX_BYTES) throw new Error('feed too large');
      const text = (await res.text()).slice(0, MAX_BYTES);
      return parseFeed(text)
        // A page with only a video has nothing to read.
        .filter((i) => firstPart(i.link) !== 'video')
        .slice(0, PER_FEED)
        .map((i) => toArticle(i, source));
    });
    const oldest = Date.now() - (source.days ?? MAX_AGE_DAYS) * DAY_MS;
    return items.filter((a) => Date.parse(a.publishedAtUtc) >= oldest);
  } catch (err) {
    restUntil.set(source.url, Date.now() + REST_MS);
    console.warn(`[news] ${new URL(source.url).host} could not be read (${(err as Error).message})`);
    return [];
  }
}

/** For tests. */
export const clearResting = () => restUntil.clear();

// ---------- Massive ----------

/** Services that pass on what companies write about themselves. */
const PRESS_RELEASES = /globe ?newswire|pr ?newswire|business ?wire|accesswire|newsfile/i;
/** Massive sends dozens of stock columns a day; more than this would push the other news off the page. */
const MARKET_STORIES = { all: 2, business: 8 };

/** Provider stories as news items. Press releases are only used when there is nothing else and `allowReleases` is on. */
export function providerArticles(stories: ProviderStory[], allowReleases: boolean): NewsItem[] {
  const written = stories.filter((s) => !PRESS_RELEASES.test(s.publisher));
  const chosen = written.length || !allowReleases ? written : stories;
  return chosen.flatMap((s) => {
    const title = plainText(s.title).slice(0, 300);
    const link = safeUrl(s.url);
    const date = new Date(s.published);
    if (!title || !link || !s.publisher || Number.isNaN(date.getTime())) return [];
    const content = plainText(s.summary);
    const summary = content.length > 280 ? content.slice(0, 277).replace(/\s+\S*$/, '') + '…' : content;
    const image = s.image ? safeUrl(s.image, true) : undefined;
    return [toArticle({ title, link, summary, content, published: date.toISOString(), image, author: bylineOf(s.author) }, { name: s.publisher, url: '', section: 'business' })];
  });
}

async function marketNews(max: number): Promise<NewsItem[]> {
  if (!stocksAvailable()) return [];
  const oldest = Date.now() - MAX_AGE_DAYS * DAY_MS;
  return providerArticles(await getProviderNews(), false).filter((a) => Date.parse(a.publishedAtUtc) >= oldest).slice(0, max);
}

/** News about one stock. Empty when there is none or the provider doesn't answer. */
export async function getStockNews(symbol: string, max = 6): Promise<NewsItem[]> {
  if (!stocksAvailable()) return [];
  const stories = await getProviderNews(symbol).catch(() => [] as ProviderStory[]);
  // A fund that holds the stock tags it too, along with many others: stories about few stocks come first.
  const about = stories.filter((s) => s.tickers.length <= 2);
  const items = [...providerArticles(about, true), ...providerArticles(stories.filter((s) => !about.includes(s)), false)].slice(0, max);
  // Stored before the reader can tap one, so its page exists.
  await indexArticles(items).catch(() => undefined);
  return items;
}

export interface FeedFilter {
  category?: string;
  query?: string;
}

function sourcesFor(filter: FeedFilter): FeedSource[] {
  if (filter.category === ARABIC) return ARABIC_SOURCES;
  return langOf(filter.query ?? '') === 'ar' ? [...FEED_SOURCES, ...ARABIC_SOURCES] : FEED_SOURCES;
}

/** All outside stories, newest first, one per link, optionally for one section or matching a search. */
export async function getFeedNews(filter: FeedFilter = {}, sources = sourcesFor(filter)): Promise<NewsItem[]> {
  const loads = sources.map(loadFeed);
  if (sources.includes(FEED_SOURCES[0]) && (!filter.category || filter.category === 'business')) {
    loads.push(marketNews(filter.category || filter.query ? MARKET_STORIES.business : MARKET_STORIES.all).catch(() => []));
  }
  const seen = new Set<string>();
  const titles = new Set<string>();
  const query = filter.query?.trim();
  const out: NewsItem[] = [];
  for (const a of (await Promise.all(loads)).flat().sort(byDate)) {
    if (filter.category && categorySlug(a) !== filter.category) continue;
    const titleKey = norm(a.title);
    if (seen.has(a.id) || titles.has(titleKey)) continue;
    if (query && !matches(query, `${a.title} ${a.summary ?? ''} ${a.sourceName}`)) continue;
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
