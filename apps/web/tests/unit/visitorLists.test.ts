import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const home = (id: string) => ({ id, slug: id, title: id, status: 'active' });
vi.mock('$lib/server/homenetStore', () => ({
  listProperties: async () => [home('villa-1'), home('flat-2')],
  getUserFavorites: async () => [],
  toggleFavorite: async () => true
}));

import { siteOrigin } from '$lib/server/siteOrigin';
import { GET as homes } from '../../src/routes/api/homenet/favorites/+server';
import { GET as prices } from '../../src/routes/api/markets/watchlist/+server';

const ask = (handler: unknown, path: string) =>
  (handler as (event: unknown) => Promise<Response>)({ url: new URL(path, 'https://site.example.com'), locals: { user: null, arabicdiraco: {} } });

describe('lists that a visitor keeps in the browser', () => {
  it('get the homes that are still there', async () => {
    const res = await ask(homes, '/api/homenet/favorites?ids=flat-2,gone-3');
    expect((await res.json()).homes.map((h: { id: string }) => h.id)).toEqual(['flat-2']);
  });

  it('get no prices for things that are not a stock or a coin', async () => {
    const res = await ask(prices, '/api/markets/watchlist?items=home:x,crypto:../../admin,,stock:');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ rows: [] });
  });

  it('need no login, unlike a member’s own watchlist', async () => {
    await expect(ask(prices, '/api/markets/watchlist')).rejects.toMatchObject({ status: 401 });
  });
});

describe('the public address of the website', () => {
  const before = { site: process.env.PUBLIC_SITE_URL, url: process.env.URL };
  beforeEach(() => {
    delete process.env.PUBLIC_SITE_URL;
    delete process.env.URL;
  });
  afterEach(() => {
    if (before.site) process.env.PUBLIC_SITE_URL = before.site;
    if (before.url) process.env.URL = before.url;
  });
  const test = new URL('https://proef--site.example.com/news');

  it('is the one Netlify gives, also on a test version', () => {
    expect(siteOrigin(test)).toBe('https://proef--site.example.com');
    process.env.URL = 'https://site.example.com';
    expect(siteOrigin(test)).toBe('https://site.example.com');
    process.env.PUBLIC_SITE_URL = 'https://www.example.com/';
    expect(siteOrigin(test)).toBe('https://www.example.com');
  });
});
