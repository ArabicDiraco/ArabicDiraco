import { describe, expect, it } from 'vitest';
import { bylineOf, decodeEntities, mixedPage, parseFeed, plainText, providerArticles, safeUrl, toArticle, type FeedSource } from '../../src/lib/server/news/rss';
import { articleHref, articleRouteParts, kicker, linkAttrs } from '../../src/lib/news/articleView';
import { deleteStoredArticle, getStoredArticle, indexArticles } from '../../src/lib/server/news/articleStore';

const now = new Date();
const iso = (minsAgo: number) => new Date(now.getTime() - minsAgo * 60_000).toUTCString();

const rss = `<?xml version="1.0"?><rss xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Feed</title>
<item><title><![CDATA[Bitcoin &amp; ether <b>rally</b>]]></title><link>https://example.com/a?x=1&amp;y=2</link>
<description>&lt;p&gt;Prices rose &amp;amp; held.&lt;/p&gt;&lt;img src="https://img.example.com/a.jpg"&gt;</description>
<pubDate>${iso(5)}</pubDate></item>
<item><title>Markets close</title><link>javascript:alert(1)</link><pubDate>${iso(10)}</pubDate></item>
<item><title>No date</title><link>https://example.com/c</link></item>
<item><title>With media</title><link>https://example.com/d</link><pubDate>${iso(20)}</pubDate>
<media:content url="http://insecure.example.com/x.jpg" medium="image"/><media:thumbnail url="https://img.example.com/d.jpg"/></item>
</channel></rss>`;

const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">Atom &#8217;story&#x2019;</title>
<link rel="alternate" href="https://example.org/e"/><updated>${new Date().toISOString()}</updated><summary>Short</summary></entry></feed>`;

const source: FeedSource = { name: 'Example', url: 'https://example.com/rss', section: 'business' };

describe('rss parsing', () => {
  it('reads RSS items, cleans text and drops bad ones', () => {
    const items = parseFeed(rss);
    expect(items.map((i) => i.title)).toEqual(['Bitcoin & ether rally', 'With media']);
    expect(items[0].link).toBe('https://example.com/a?x=1&y=2');
    expect(items[0].summary).toBe('Prices rose & held.');
    expect(items[0].image).toBe('https://img.example.com/a.jpg');
    // the http image is skipped for the https thumbnail
    expect(items[1].image).toBe('https://img.example.com/d.jpg');
  });

  it('reads Atom entries', () => {
    const [e] = parseFeed(atom);
    expect(e.title).toBe('Atom ’story’');
    expect(e.link).toBe('https://example.org/e');
  });

  it('never lets markup or odd urls through', () => {
    expect(plainText('&lt;script&gt;alert(1)&lt;/script&gt;Hi')).toBe('Hi');
    expect(decodeEntities('&#0;&#x110000;&bogus;')).toBe('&bogus;');
    expect(safeUrl('data:text/html,hi')).toBeUndefined();
    expect(safeUrl('http://a.example/x', true)).toBeUndefined();
  });

  it('turns items into on-site /article/{hash}/{idNumber} stories that stay on Arabic Diraco', async () => {
    const a = toArticle(parseFeed(rss)[0], source);
    const parts = articleRouteParts(a);
    expect(parts.hash).toMatch(/^[a-f0-9]{10}$/);
    expect(parts.idNumber).toMatch(/^\d{8}$/);
    expect(articleHref(a)).toBe(`/article/${parts.hash}/${parts.idNumber}`);
    expect(linkAttrs(a)).toEqual({});
    expect(kicker(a)).toBe('Example');
    expect(a.category).toEqual({ name: 'Business', slug: 'business' });

    await indexArticles([a]);
    const stored = await getStoredArticle(parts.hash, parts.idNumber);
    expect(stored?.title).toBe('Bitcoin & ether rally');
    expect(stored?.externalUrl).toBe('https://example.com/a?x=1&y=2');
    await deleteStoredArticle(parts.hash, parts.idNumber);
  });
});

describe('mixing', () => {
  const own = (n: number, minsAgo: number) => ({ id: `own${n}`, slug: `own-${n}`, title: `Own ${n}`, publishedAtUtc: new Date(now.getTime() - minsAgo * 60_000).toISOString() }) as any;
  const ext = (n: number, minsAgo: number) => ({ ...own(n, minsAgo), id: `rss${n}`, externalUrl: `https://example.com/${n}` });

  it('merges by date across pages', async () => {
    const ours = [own(1, 1), own(2, 30), own(3, 60)];
    const feed = [ext(1, 10), ext(2, 40), ext(3, 90)];
    const load = async (count: number) => ({ items: ours.slice(0, count), totalCount: ours.length });
    const p1 = await mixedPage(load, feed, 1, 4);
    expect(p1.items.map((a) => a.id)).toEqual(['own1', 'rss1', 'own2', 'rss2']);
    expect(p1.totalCount).toBe(6);
    const p2 = await mixedPage(load, feed, 2, 4);
    expect(p2.items.map((a) => a.id)).toEqual(['own3', 'rss3']);
  });

  it('still shows outside stories when our API is down', async () => {
    const p = await mixedPage(async () => { throw new Error('down'); }, [ext(1, 1)], 1, 12);
    expect(p.items).toHaveLength(1);
  });
});

describe('news from the stock data provider', () => {
  const story = (publisher: string, over = {}) => ({ title: 'A &amp; B', url: `https://x.example/${publisher}`, summary: '<b>Up</b> today', published: new Date().toISOString(), image: 'https://x.example/a.jpg', author: 'Sam Reed', publisher, tickers: ['A'], ...over });

  it('credits the publisher and cleans the text', () => {
    const [a] = providerArticles([story('The Motley Fool')], false);
    expect(a).toMatchObject({ title: 'A & B', summary: 'Up today', sourceName: 'The Motley Fool', byline: 'Sam Reed', heroImageUrl: 'https://x.example/a.jpg', category: { slug: 'business' } });
  });

  it('reads a name from the ways feeds write one', () => {
    expect(['<![CDATA[By Lena Haddad]]>', 'desk@paper.com (Lena Haddad)', 'The Paper by Lena Haddad', 'desk@paper.com', 'Not Specified', ''].map(bylineOf)).toEqual(['Lena Haddad', 'Lena Haddad', 'Lena Haddad', undefined, undefined, undefined]);
  });

  it('uses press releases only when asked and nothing else exists', () => {
    const release = story('GlobeNewswire Inc.');
    expect(providerArticles([release], false)).toEqual([]);
    expect(providerArticles([release], true)).toHaveLength(1);
    expect(providerArticles([release, story('Benzinga')], true).map((a) => a.sourceName)).toEqual(['Benzinga']);
  });

  it('drops stories without a safe link, date or publisher', () => {
    expect(providerArticles([story('A', { url: 'javascript:alert(1)' }), story('B', { published: '' }), story('')], true)).toEqual([]);
  });
});
