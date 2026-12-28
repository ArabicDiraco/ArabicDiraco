import { describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { appCoinPage, appStockPage, newsQuery, thin } from '$lib/server/appMarkets';
import type { CryptoCoin } from '$lib/markets/types';

const points = Array.from({ length: 1000 }, (_, i) => ({ t: i, price: i + 1 }));

describe('app market pages', () => {
  it('thins long charts but keeps both ends', () => {
    const few = thin(points);
    expect(few).toHaveLength(180);
    expect([few[0].t, few.at(-1)!.t]).toEqual([0, 999]);
    expect(thin(points.slice(0, 5))).toHaveLength(5);
  });

  it('looks for the everyday name in the news', () => {
    expect(['The Coca-Cola Company', 'Apple Inc.', 'JPMorgan Chase & Co.', 'Amazon.com, Inc.', 'Visa Inc.', "McDonald's Corporation", 'Meta Platforms, Inc.', 'Costco'].map(newsQuery)).toEqual(
      ['Coca-Cola', 'Apple', 'JPMorgan Chase', 'Amazon.com', 'Visa', "McDonald's", 'Meta', 'Costco']
    );
  });

  it('gives the ranges a price moves in', () => {
    const quote = { symbol: 'ABC', name: 'Abc', sector: null, price: 5, previousClose: 4, change: 1, changePercent: 25, open: 4, high: 6, low: 3, volume: 10, asOf: '2026-12-21' };
    const page = appStockPage('ABC', 'Abc', quote, null, '3M', ['3M'], [], { low: 1, high: 9 });
    expect(page).toMatchObject({ asOf: '2026-12-21', spans: [{ label: 'Day range', low: 3, high: 6 }, { label: '52-week range', low: 1, high: 9 }] });
  });

  it('leaves out figures nobody has', () => {
    const page = appStockPage('ABC', 'Abc', null, null, '3M', ['3M'], []);
    expect(page).toMatchObject({ figures: [], facts: [], asset: { price: null, kind: 'stock', symbol: 'ABC' }, note: 'No recent price for this stock.' });
    expect(page.spans).toEqual([]);
    const coin = { id: 'btc', symbol: 'BTC', name: 'Bitcoin', price: 5, rank: 1, maxSupply: null, circulatingSupply: null, change24h: 1, change7d: null, sparkline: [] } as unknown as CryptoCoin;
    expect(appCoinPage(coin, '7D', ['7D'], points).figures).toEqual([{ label: 'Max supply', value: 'No limit' }]);
  });
});
