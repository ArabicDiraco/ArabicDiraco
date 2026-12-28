import type { PageServerLoad } from './$types';
import { INDEX_FUNDS } from '$lib/markets/catalog';
import { getTopCoins } from '$lib/server/markets/crypto';
import { getRates } from '$lib/server/markets/currencies';
import { getCatalogQuotes, getStockQuotes, stocksAvailable } from '$lib/server/markets/stocks';
import { getWatchlist } from '$lib/server/markets/watchlist';
import { coinRow, stockRow, watchedSet, watchlistRows } from '$lib/server/markets/rows';
import { apiConfigured } from '$lib/server/api';
import { practiceInstruments } from '$lib/server/invest/practice';
import type { WatchItem } from '$lib/markets/types';

const settled = <T>(r: PromiseSettledResult<T>, fallback: T) => (r.status === 'fulfilled' ? r.value : fallback);

export const load: PageServerLoad = async ({ locals, depends }) => {
  depends('markets:watchlist');
  depends('markets:invest');
  const items: WatchItem[] = locals.user ? await getWatchlist(locals.user.id).catch(() => []) : [];
  const watched = watchedSet(items);

  const [indices, stocks, coins, practice, rates] = await Promise.allSettled([
    stocksAvailable() ? getStockQuotes(INDEX_FUNDS.map((f) => f.symbol)) : Promise.reject(new Error('off')),
    stocksAvailable() ? getCatalogQuotes() : Promise.reject(new Error('off')),
    getTopCoins(),
    practiceInstruments(locals.arabicdiraco),
    getRates()
  ]);

  const quotes = settled(stocks, []);
  const sorted = [...quotes].filter((q) => q.changePercent !== null).sort((a, b) => b.changePercent! - a.changePercent!);
  const allCoinRows = settled(coins, []).slice(0, 30).map((c) => coinRow(c, watched));
  const instruments = settled(practice, []).filter((i) => i.status !== 'delisted');
  const mine = await watchlistRows(items, instruments).catch(() => []);

  return {
    indices: settled(indices, []).map((q) => ({ ...q, label: INDEX_FUNDS.find((f) => f.symbol === q.symbol)!.name })),
    asOf: quotes[0]?.asOf ?? null,
    gainers: sorted.slice(0, 4).map((q) => stockRow(q, watched)),
    losers: sorted.slice(-4).reverse().map((q) => stockRow(q, watched)),
    coins: allCoinRows.slice(0, 8),
    allCoins: allCoinRows,
    instruments,
    watchedKeys: [...watched],
    signedIn: !!locals.user,
    /** Practice accounts are kept in the browser, without logging in. */
    onDevice: !apiConfigured(),
    watchlist: mine,
    rates: settled(rates, null),
    stocksOk: stocks.status === 'fulfilled' && quotes.length > 0,
    cryptoOk: coins.status === 'fulfilled'
  };
};
