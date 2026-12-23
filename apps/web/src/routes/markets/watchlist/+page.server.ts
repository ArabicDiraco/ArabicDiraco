import type { AssetRow } from '$lib/markets/types';
import type { PageServerLoad } from './$types';
import { getWatchlist, watchlistAvailable } from '$lib/server/markets/watchlist';
import { watchlistRows } from '$lib/server/markets/rows';
import { stocksAvailable } from '$lib/server/markets/stocks';
import { practiceInstruments } from '$lib/server/invest/practice';

export const load: PageServerLoad = async ({ locals, depends }) => {
  depends('markets:watchlist');
  // Without an account the list is in the visitor's browser, and the page fills itself in.
  if (!locals.user) return { onDevice: true, available: true, stocks: [] as AssetRow[], coins: [] as AssetRow[] };
  const [items, practice] = await Promise.all([
    getWatchlist(locals.user.id).catch(() => []),
    stocksAvailable() ? Promise.resolve([]) : practiceInstruments(locals.arabicdiraco).catch(() => [])
  ]);
  const rows = await watchlistRows(items, practice);
  return {
    onDevice: false,
    available: watchlistAvailable(),
    stocks: rows.filter((r) => r.kind === 'stock'),
    coins: rows.filter((r) => r.kind === 'crypto')
  };
};
