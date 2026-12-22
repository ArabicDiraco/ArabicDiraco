import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { privateHeaders, requireAppUser } from '$lib/server/appLogin';
import { appAsset } from '$lib/server/appMarkets';
import { MarketError } from '$lib/server/markets/cache';
import { watchlistRows } from '$lib/server/markets/rows';
import { addToWatchlist, getWatchlist, removeFromWatchlist, validAsset } from '$lib/server/markets/watchlist';

/** The same watchlist as on the website. */
export const GET: RequestHandler = async ({ request }) => {
  const user = await requireAppUser(request);
  const rows = await watchlistRows(await getWatchlist(user.id));
  return json({ rows: rows.map((r) => appAsset(r)) }, { headers: privateHeaders });
};

/** Body: { kind, symbol, name, watched }. */
export const POST: RequestHandler = async ({ request }) => {
  const user = await requireAppUser(request);
  const body = await request.json().catch(() => null);
  const asset = validAsset(body?.kind, body?.symbol);
  if (!asset || typeof body.watched !== 'boolean') throw error(400, 'Unknown stock or coin.');
  const name = typeof body.name === 'string' ? body.name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120) : '';
  try {
    if (body.watched) await addToWatchlist(user.id, asset.kind, asset.symbol, name || asset.symbol);
    else await removeFromWatchlist(user.id, asset.kind, asset.symbol);
  } catch (err) {
    if (err instanceof MarketError) throw error(err.status, err.message);
    throw err;
  }
  return json({ watched: body.watched }, { headers: privateHeaders });
};
