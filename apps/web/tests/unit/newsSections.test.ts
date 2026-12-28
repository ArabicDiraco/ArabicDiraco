import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { articleHref, kicker, langOf, newsCategories, shortDate } from '../../src/lib/news/articleView';
import { newsWords } from '../../src/lib/news/words';
import { clearMarketCache } from '../../src/lib/server/markets/cache';
import { ARABIC_SOURCES, bylineOf, clearResting, FEED_SOURCES, getFeedNews } from '../../src/lib/server/news/rss';
import { load } from '../../src/routes/news/category/[category]/+page.server';

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toUTCString();
const item = (title: string, link: string, hours = 1) => `<item><title>${title}</title><link>${link}</link><description>${title}.</description><pubDate>${ago(hours)}</pubDate><media:content url="https://img.example.com/${encodeURIComponent(link)}.jpg" medium="image"/></item>`;
const rss = (...items: string[]) => `<rss xmlns:media="http://search.yahoo.com/mrss/"><channel>${items.join('')}</channel></rss>`;

/** What each address answers; all others are down. */
let answers: Record<string, string> = {};
let asked: string[] = [];

beforeEach(() => {
  clearMarketCache();
  clearResting();
  answers = {};
  asked = [];
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', (input: string | URL) => {
    asked.push(String(input));
    const body = answers[String(input)];
    return body ? Promise.resolve(new Response(body)) : Promise.reject(new Error('down'));
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const feedOf = (name: string, section: string, list = FEED_SOURCES) => list.find((s) => s.name === name && s.section === section)!.url;

describe('the news by subject', () => {
  it('has publishers for every subject', () => {
    const all = [...FEED_SOURCES, ...ARABIC_SOURCES];
    for (const c of newsCategories.slice(1)) expect(all.filter((s) => s.section === c.slug).length, c.name).toBeGreaterThan(0);
    expect(new Set(all.map((s) => s.url)).size).toBe(all.length);
    for (const s of all) for (const url of [s.url, s.site!]) expect(url, s.name).toMatch(/^https:\/\//);
  });

  it('puts what Al Jazeera writes under the subject in its address, without the videos', async () => {
    answers[feedOf('Al Jazeera', 'world')] = rss(
      item('A visit', 'https://www.aljazeera.com/news/2026/12/24/a-visit'),
      item('A trade deal', 'https://www.aljazeera.com/economy/2026/12/24/a-trade-deal'),
      item('What it means', 'https://www.aljazeera.com/opinions/2026/12/24/what-it-means'),
      item('Watch', 'https://www.aljazeera.com/video/newsfeed/2026/12/24/watch')
    );
    const titles = async (category?: string) => (await getFeedNews({ category })).map((a) => a.title);
    expect((await titles()).sort()).toEqual(['A trade deal', 'A visit', 'What it means']);
    expect(await titles('world')).toEqual(['A visit']);
    expect(await titles('business')).toEqual(['A trade deal']);
    expect(await titles('opinion')).toEqual(['What it means']);
  });

  it('keeps a story longer when its publisher does not write every day', async () => {
    answers[feedOf('NASA', 'science')] = rss(item('A launch', 'https://www.nasa.gov/a-launch', 24 * 12), item('Long ago', 'https://www.nasa.gov/long-ago', 24 * 40));
    answers[feedOf('BBC News', 'science')] = rss(item('Last week', 'https://www.bbc.co.uk/news/articles/a', 24 * 12));
    expect((await getFeedNews({ category: 'science' })).map((a) => a.title)).toEqual(['A launch']);
  });

  it('leaves a publisher that does not answer alone for a while', async () => {
    const down = feedOf('NASA', 'science');
    await getFeedNews({ category: 'science' });
    await getFeedNews({ category: 'science' });
    expect(asked.filter((u) => u === down)).toHaveLength(1);
  });

  it('gives only the name of who wrote it', () => {
    expect(bylineOf('Lena Haddad, Professor of Modern History, University of Leeds')).toBe('Lena Haddad');
    expect(bylineOf('Lena Haddad, Sam Reed')).toBe('Lena Haddad, Sam Reed');
  });
});

describe('news in Arabic', () => {
  const link = 'https://www.bbc.com/arabic/articles/abc';
  beforeEach(() => {
    answers[feedOf('BBC News عربي', 'arabic', ARABIC_SOURCES)] = rss(item('دبي تفتتح جسرًا جديدًا', link));
    answers[feedOf('BBC News', 'world')] = rss(item('A bridge in Dubai', 'https://www.bbc.co.uk/news/articles/b'));
  });

  it('has its own page and does not come between the English news', async () => {
    expect((await getFeedNews()).map((a) => a.title)).toEqual(['A bridge in Dubai']);
    const [story] = await getFeedNews({ category: 'arabic' });
    expect(story).toMatchObject({ title: 'دبي تفتتح جسرًا جديدًا', category: { slug: 'arabic' }, externalUrl: link });
    expect(kicker(story)).toBe('BBC News عربي');
    expect(articleHref(story)).toMatch(/^\/article\/[a-f0-9]{10}\/\d{8}$/);
  });

  it('is found with Arabic words, written with or without the small signs', async () => {
    expect((await getFeedNews({ query: 'جسرا' })).map((a) => a.title)).toEqual(['دبي تفتتح جسرًا جديدًا']);
    expect((await getFeedNews({ query: 'bridge' })).map((a) => a.title)).toEqual(['A bridge in Dubai']);
  });

  it('comes with words and dates in Arabic', () => {
    expect([langOf('BBC News عربي'), langOf('Dubai')]).toEqual(['ar', 'en']);
    expect(shortDate('2026-12-24T12:00:00Z', 'ar')).toBe('24 ديسمبر');
    expect(Object.keys(newsWords.ar).sort()).toEqual(Object.keys(newsWords.en).sort());
    for (const [key, word] of Object.entries(newsWords.ar)) expect(langOf(typeof word === 'string' ? word : key === 'by' ? 'ب' : (word as (a: any, b?: any) => string)('X', 2)), key).toBe('ar');
  });
});

describe('the page of a subject', () => {
  const none = { getNews: async () => ({ items: [], totalCount: 0 }) };
  const open = (category: string, search = '', arabicdiraco: unknown = none) =>
    Promise.resolve(load({ params: { category }, url: new URL(`https://site.test/news/category/${category}${search}`), locals: { arabicdiraco } } as never)).then(
      (data) => ({ status: 200, category: (data as { category: string }).category }),
      (e: { status: number; location?: string }) => ({ status: e.status, location: e.location })
    );

  it('is there for every subject, also when no publisher answers', async () => {
    for (const c of newsCategories.slice(1)) expect(await open(c.slug), c.name).toEqual({ status: 200, category: c.slug });
  });

  it('is not there for a subject that nobody writes about', async () => {
    for (const c of ['qwerty', 'constructor', '__proto__']) expect((await open(c)).status, c).toBe(404);
    expect((await open('sport', '', { getNews: async () => ({ items: [{ id: 'a', title: 'A match', publishedAtUtc: ago(1) }], totalCount: 1 }) })).status).toBe(200);
  });

  it('sends other names of a subject to its address', async () => {
    expect(await open('analysis', '?page=2')).toEqual({ status: 301, location: '/news/category/opinion?page=2' });
    expect(await open('Business')).toEqual({ status: 301, location: '/news/category/business' });
    expect(await open('all')).toEqual({ status: 301, location: '/news' });
  });
});
