import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

import { newsCategories } from '../../src/lib/news/articleView';
import { siteContent } from '../../src/lib/server/content';
import { clearMarketCache } from '../../src/lib/server/markets/cache';
import { GET } from '../../src/routes/sitemap.xml/+server';
import { hasPage } from '../routes';

beforeEach(() => {
  clearMarketCache();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the list of pages for search engines', () => {
  it('has every kind of page once, also when nobody else answers, and each one exists', async () => {
    const res = await GET({ url: new URL('https://site.example/sitemap.xml'), locals: { arabicdiraco: siteContent(fetch) } } as any);
    expect(res.headers.get('content-type')).toContain('application/xml');
    const xml = await res.text();
    const paths = [...xml.matchAll(/<loc>https:\/\/site\.example(\/[^<]*)<\/loc>/g)].map((m) => decodeURIComponent(m[1]));
    expect(paths.length).toBe(xml.split('<url>').length - 1);
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) expect(hasPage(path), path).toBe(true);
    for (const start of ['/books/', '/audio/', '/radio/', '/tv/']) expect(paths.filter((p) => p.startsWith(start)).length, start).toBeGreaterThan(10);
    expect(paths.filter((p) => p.startsWith('/news/category/'))).toHaveLength(newsCategories.length - 1);
  });
});
