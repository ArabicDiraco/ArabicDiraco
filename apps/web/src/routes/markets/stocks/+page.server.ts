import type { PageServerLoad } from './$types';
import { SECTORS } from '$lib/markets/catalog';
import type { AssetRow } from '$lib/markets/types';
import { listPracticeStocks, listStocks } from '$lib/server/markets/lists';
import { watchedSet } from '$lib/server/markets/rows';
import { stocksAvailable } from '$lib/server/markets/stocks';
import { getWatchlist } from '$lib/server/markets/watchlist';

export const load: PageServerLoad = async ({ url, locals, depends }) => {
  depends('markets:watchlist');
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40);
  const sector = url.searchParams.get('sector') ?? '';
  const watched = watchedSet(locals.user ? await getWatchlist(locals.user.id).catch(() => []) : []);
  /** Without a source of real prices the companies are here with those of practice investing, marked as such. */
  const practice = !stocksAvailable();
  try {
    if (practice) return { q, sector, practice, asOf: null, failed: false, ...(await listPracticeStocks(locals.arabicdiraco, q, sector, watched)) };
    return { q, sector, practice, sectors: SECTORS, failed: false, ...(await listStocks(q, sector, watched)) };
  } catch {
    return { q, sector, practice, sectors: SECTORS, rows: [] as AssetRow[], asOf: null, failed: true };
  }
};
