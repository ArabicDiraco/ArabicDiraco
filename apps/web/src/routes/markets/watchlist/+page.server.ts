import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getWatchlist, watchlistAvailable } from '$lib/server/markets/watchlist';
import { watchlistRows } from '$lib/server/markets/rows';
import { stocksAvailable } from '$lib/server/markets/stocks';
import { practiceInstruments } from '$lib/server/invest/practice';

export const load: PageServerLoad = async ({ locals, depends }) => {
  if (!locals.user) throw redirect(303, '/login?redirectTo=/markets/watchlist');
  depends('markets:watchlist');
  const [items, practice] = await Promise.all([
    getWatchlist(locals.user.id).catch(() => []),
    stocksAvailable() ? Promise.resolve([]) : practiceInstruments(locals.arabicdiraco).catch(() => [])
  ]);
  const rows = await watchlistRows(items, practice);
  return {
    available: watchlistAvailable(),
    stocks: rows.filter((r) => r.kind === 'stock'),
    coins: rows.filter((r) => r.kind === 'crypto')
  };
};
