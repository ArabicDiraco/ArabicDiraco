import type { PageServerLoad } from './$types';
import { SECTORS } from '$lib/markets/catalog';
import type { AssetRow } from '$lib/markets/types';
import { listStocks } from '$lib/server/markets/lists';
import { watchedSet } from '$lib/server/markets/rows';
import { stocksAvailable } from '$lib/server/markets/stocks';
import { getWatchlist } from '$lib/server/markets/watchlist';

export const load: PageServerLoad = async ({ url, locals, depends }) => {
  depends('markets:watchlist');
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40);
  const sector = url.searchParams.get('sector') ?? '';
  const watched = watchedSet(locals.user ? await getWatchlist(locals.user.id).catch(() => []) : []);
  const none = { q, sector, sectors: SECTORS, rows: [] as AssetRow[], asOf: null, failed: true };
  if (!stocksAvailable()) return none;
  try {
    return { q, sector, sectors: SECTORS, ...(await listStocks(q, sector, watched)), failed: false };
  } catch {
    return none;
  }
};
