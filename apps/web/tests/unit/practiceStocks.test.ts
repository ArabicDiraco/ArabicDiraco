import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
// Like the live site: no development mode, so without settings there is no API either.
vi.mock('$app/environment', () => ({ dev: false, browser: false, building: false }));
vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('$env/dynamic/public', () => ({ env }));
vi.mock('$lib/server/markets/watchlist', () => ({
  getWatchlist: async () => [{ kind: 'stock', symbol: 'MSFT', name: 'Microsoft Corporation' }],
  isWatched: async () => false
}));

import { INDEX_FUNDS, STOCK_CATALOG } from '$lib/markets/catalog';
import { logoUrl } from '$lib/markets/logos';
import { load as loadList } from '../../src/routes/markets/stocks/+page.server';
import { load as loadStock } from '../../src/routes/markets/stocks/[symbol]/+page.server';

const list = async (query = '', user: unknown = null) =>
  (await loadList({ url: new URL(`https://site.test/markets/stocks${query}`), locals: { user, arabicdiraco: {} }, depends: () => {} } as never)) as {
    practice: boolean;
    failed: boolean;
    asOf: string | null;
    sectors: string[];
    rows: { id: string; name: string; sector: string | null; practice?: boolean; price: number | null; href: string; watched: boolean }[];
  };

const stock = (symbol: string) =>
  Promise.resolve(loadStock({ params: { symbol }, url: new URL(`https://site.test/markets/stocks/${symbol}`), locals: {}, depends: () => {} } as never)).then(
    () => null,
    (e: { status: number; location?: string }) => ({ status: e.status, location: e.location })
  );

describe('stocks without a source of real prices', () => {
  beforeEach(() => {
    for (const k of Object.keys(env)) delete env[k];
  });

  it('lists every company and fund, each marked as practice and leading to practice investing', async () => {
    const data = await list();
    expect(data).toMatchObject({ practice: true, failed: false, asOf: null });
    expect(data.rows.length).toBeGreaterThanOrEqual(STOCK_CATALOG.length);
    for (const row of data.rows) {
      expect(row.practice, row.id).toBe(true);
      expect(row.price, row.id).toBeGreaterThan(0);
      expect(row.href).toBe(`/invest/${row.id}`);
    }
  });

  it('has something in every sector it offers', async () => {
    for (const sector of (await list()).sectors) {
      const { rows } = await list(`?sector=${encodeURIComponent(sector)}`);
      expect(rows.length, sector).toBeGreaterThan(0);
      expect(new Set(rows.map((r) => r.sector))).toEqual(new Set([sector]));
    }
  });

  it('finds a company by a part of its name or by its ticker', async () => {
    expect((await list('?q=tesl')).rows.map((r) => r.id)).toEqual(['TSLA']);
    expect((await list('?q=nvda')).rows.map((r) => r.id)).toEqual(['NVDA']);
    expect((await list('?q=no-such-company')).rows).toEqual([]);
  });

  it('shows what somebody follows', async () => {
    const { rows } = await list('', { id: 'u1' });
    expect(rows.filter((r) => r.watched).map((r) => r.id)).toEqual(['MSFT']);
  });

  it('sends the page of a stock to practice investing, where every one of ours exists', async () => {
    const known = new Set((await list()).rows.map((r) => r.id));
    for (const { symbol } of [...STOCK_CATALOG, ...INDEX_FUNDS]) {
      expect(known.has(symbol), symbol).toBe(true);
      expect(await stock(symbol)).toEqual({ status: 302, location: `/invest/${symbol}` });
    }
  });

  it('says that a stock is not there instead of that the site is broken', async () => {
    expect((await stock('ORCL'))?.status).toBe(404);
    expect((await stock('not a stock'))?.status).toBe(301);
  });
});

describe('logos', () => {
  it('asks for Berkshire Hathaway by its website: its ticker gives the logo of another company', () => {
    expect(logoUrl('stock', 'BRK.B', 36)).toContain('/berkshirehathaway.com?');
    expect(logoUrl('stock', 'AAPL', 36)).toContain('/ticker/AAPL?');
    expect(logoUrl('crypto', 'btc', 36)).toContain('/crypto/BTC?');
  });
});
