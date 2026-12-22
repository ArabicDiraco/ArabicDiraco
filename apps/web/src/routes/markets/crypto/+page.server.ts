import type { PageServerLoad } from './$types';
import type { AssetRow } from '$lib/markets/types';
import { listCoins } from '$lib/server/markets/lists';
import { watchedSet } from '$lib/server/markets/rows';
import { getWatchlist } from '$lib/server/markets/watchlist';

export const load: PageServerLoad = async ({ url, locals, depends }) => {
  depends('markets:watchlist');
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40);
  const watched = watchedSet(locals.user ? await getWatchlist(locals.user.id).catch(() => []) : []);
  try {
    return { q, rows: await listCoins(q, watched), failed: false };
  } catch {
    return { q, rows: [] as AssetRow[], failed: true };
  }
};
