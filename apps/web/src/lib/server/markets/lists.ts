import type { ArabicDiracoClient } from '@arabicdiraco/sdk';
import { practiceRow } from '$lib/markets/practiceRow';
import { assetHref, type AssetRow } from '$lib/markets/types';
import { practiceInstruments } from '$lib/server/invest/practice';
import { getCoins, getTopCoins, searchCoins } from './crypto';
import { coinRow, stockRow } from './rows';
import { getCatalogQuotes, getStockQuotes, searchStocks } from './stocks';

/** The stock list, or what a search finds, with prices. Used by the pages and the app. */
export async function listStocks(q: string, sector: string, watched: Set<string>): Promise<{ rows: AssetRow[]; asOf: string | null }> {
  if (!q) {
    const quotes = await getCatalogQuotes();
    return { rows: quotes.filter((x) => !sector || x.sector === sector).map((x) => stockRow(x, watched)), asOf: quotes[0]?.asOf ?? null };
  }
  const hits = await searchStocks(q);
  const quotes = new Map((await getStockQuotes(hits.map((h) => h.symbol)).catch(() => [])).map((x) => [x.symbol, x]));
  const rows = hits.map((h): AssetRow => {
    const quote = quotes.get(h.symbol);
    return quote
      ? { ...stockRow(quote, watched), name: h.name }
      : { kind: 'stock', id: h.symbol, ticker: h.symbol, name: h.name, image: null, price: null, changePercent: null, href: assetHref('stock', h.symbol), watched: watched.has(`stock:${h.symbol}`) };
  });
  return { rows, asOf: [...quotes.values()][0]?.asOf ?? null };
}

/** The companies and funds to practise with. Their prices are made up: only for a page that says so. */
export async function listPracticeStocks(api: ArabicDiracoClient, q: string, sector: string, watched: Set<string>) {
  const all = (await practiceInstruments(api)).filter((i) => i.status !== 'delisted').map((i) => practiceRow(i, watched));
  const needle = q.toLowerCase();
  return {
    rows: all.filter((r) => (needle ? `${r.ticker} ${r.name}`.toLowerCase().includes(needle) : !sector || r.sector === sector)),
    sectors: [...new Set(all.map((r) => r.sector).filter((s): s is string => !!s))]
  };
}

/** The top coins, or what a search finds, with prices. */
export async function listCoins(q: string, watched: Set<string>): Promise<AssetRow[]> {
  if (!q) return (await getTopCoins()).map((c) => coinRow(c, watched));
  const hits = await searchCoins(q);
  const coins = new Map((await getCoins(hits.map((h) => h.id)).catch(() => [])).map((c) => [c.id, c]));
  return hits.map((h): AssetRow => {
    const c = coins.get(h.id);
    return c
      ? coinRow(c, watched)
      : { kind: 'crypto', id: h.id, ticker: h.symbol, name: h.name, image: h.image ?? null, price: null, changePercent: null, href: assetHref('crypto', h.id), watched: watched.has(`crypto:${h.id}`) };
  });
}
