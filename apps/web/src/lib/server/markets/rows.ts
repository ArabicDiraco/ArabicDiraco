import type { BrokerageInstrument } from '@arabicdiraco/sdk';
import { assetHref, type AssetRow, type CryptoCoin, type StockQuote, type WatchItem } from '$lib/markets/types';
import { getCoins } from './crypto';
import { getStockQuotes, stocksAvailable } from './stocks';

const key = (kind: string, id: string) => `${kind}:${id}`;

export function stockRow(q: StockQuote, watched: Set<string>): AssetRow {
  return {
    kind: 'stock',
    id: q.symbol,
    ticker: q.symbol,
    name: q.name,
    image: null,
    price: q.price,
    changePercent: q.changePercent,
    volume: q.volume,
    sector: q.sector,
    href: assetHref('stock', q.symbol),
    watched: watched.has(key('stock', q.symbol))
  };
}

export function coinRow(c: CryptoCoin, watched: Set<string>): AssetRow {
  return {
    kind: 'crypto',
    id: c.id,
    ticker: c.symbol,
    name: c.name,
    image: c.image,
    price: c.price,
    changePercent: c.change24h,
    change7d: c.change7d,
    marketCap: c.marketCap,
    volume: c.volume24h,
    sparkline: c.sparkline,
    href: assetHref('crypto', c.id),
    watched: watched.has(key('crypto', c.id))
  };
}

export function watchedSet(items: WatchItem[]): Set<string> {
  return new Set(items.map((i) => key(i.kind, i.symbol)));
}

/** Watchlist entries with their current prices; an entry keeps its row (without price) when data is missing. */
export async function watchlistRows(items: WatchItem[], practiceList: BrokerageInstrument[] = []): Promise<AssetRow[]> {
  const stocks = items.filter((i) => i.kind === 'stock').map((i) => i.symbol);
  const coins = items.filter((i) => i.kind === 'crypto').map((i) => i.symbol);
  const liveStocks = stocksAvailable();
  const [quotes, coinData] = await Promise.all([
    stocks.length && liveStocks ? getStockQuotes(stocks).catch(() => []) : Promise.resolve([] as StockQuote[]),
    getCoins(coins).catch(() => [] as CryptoCoin[])
  ]);
  const all = watchedSet(items);
  const qMap = new Map(quotes.map((q) => [q.symbol, q]));
  const pMap = new Map(practiceList.map((p) => [p.symbol.toUpperCase(), p]));
  const cMap = new Map(coinData.map((c) => [c.id, c]));
  return items.map((i) => {
    if (i.kind === 'stock') {
      const q = qMap.get(i.symbol);
      if (q) return { ...stockRow(q, all), name: q.name === q.symbol ? i.name : q.name };
      const p = pMap.get(i.symbol.toUpperCase());
      if (p) {
        return {
          kind: 'stock',
          id: p.symbol,
          ticker: p.symbol,
          name: p.name || i.name,
          image: null,
          price: p.quote?.price ?? null,
          changePercent: p.quote?.changePercent ?? null,
          volume: null,
          sector: p.sector ?? null,
          href: `/invest/${encodeURIComponent(p.symbol)}`,
          watched: true
        };
      }
      return blank(i, liveStocks);
    }
    const c = cMap.get(i.symbol);
    return c ? coinRow(c, all) : blank(i, liveStocks);
  });
}

function blank(i: WatchItem, liveStocks = true): AssetRow {
  return {
    kind: i.kind,
    id: i.symbol,
    ticker: i.kind === 'stock' ? i.symbol : i.name,
    name: i.name,
    image: null,
    price: null,
    changePercent: null,
    href: i.kind === 'stock' && !liveStocks ? `/invest/${encodeURIComponent(i.symbol)}` : assetHref(i.kind, i.symbol),
    watched: true
  };
}
