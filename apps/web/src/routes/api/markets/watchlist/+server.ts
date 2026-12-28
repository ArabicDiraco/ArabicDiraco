import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readJson } from '$lib/server/chatHttp';
import { practiceInstruments } from '$lib/server/invest/practice';
import { MarketError } from '$lib/server/markets/cache';
import { watchlistRows } from '$lib/server/markets/rows';
import { stocksAvailable } from '$lib/server/markets/stocks';
import { addToWatchlist, getWatchlist, removeFromWatchlist, validAsset } from '$lib/server/markets/watchlist';

const MAX_ITEMS = 100;

function signedIn(locals: App.Locals) {
  if (!locals.user) throw error(401, 'Log in to use your watchlist.');
  return locals.user;
}

async function respond(fn: () => Promise<unknown>) {
  try {
    return json(await fn(), { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    if (err instanceof MarketError) return json({ error: err.message }, { status: err.status });
    throw err;
  }
}

/**
 * A member's watchlist; or, with `?items=crypto:bitcoin,stock:AAPL`, today's prices of the stocks and coins that a
 * visitor without an account follows in their own browser.
 */
export const GET: RequestHandler = async ({ locals, url }) => {
  const asked = url.searchParams.get('items');
  if (asked !== null) {
    const items = asked
      .split(',')
      .slice(0, MAX_ITEMS)
      .map((item) => validAsset(item.slice(0, item.indexOf(':')), item.slice(item.indexOf(':') + 1)))
      .filter((a) => a !== null)
      .map((a) => ({ ...a, name: a.symbol, addedAt: '' }));
    const practice = stocksAvailable() ? [] : await practiceInstruments(locals.arabicdiraco).catch(() => []);
    const rows = (await watchlistRows(items, practice)).filter((r) => r.price !== null);
    return json({ rows }, { headers: { 'cache-control': 'public, max-age=60' } });
  }
  const user = signedIn(locals);
  return respond(async () => ({ items: await getWatchlist(user.id) }));
};

/** Body: { kind: 'stock' | 'crypto', symbol, name } */
export const POST: RequestHandler = async ({ locals, request }) => {
  const user = signedIn(locals);
  const body = await readJson(request);
  const asset = validAsset(body.kind, body.symbol);
  if (!asset) return json({ error: 'Unknown stock or coin.' }, { status: 400 });
  const name = typeof body.name === 'string' ? body.name.replace(/[\u0000-\u001f]/g, '').trim() : '';
  return respond(async () => {
    await addToWatchlist(user.id, asset.kind, asset.symbol, name || asset.symbol);
    return { watched: true };
  });
};

export const DELETE: RequestHandler = async ({ locals, request }) => {
  const user = signedIn(locals);
  const body = await readJson(request);
  const asset = validAsset(body.kind, body.symbol);
  if (!asset) return json({ error: 'Unknown stock or coin.' }, { status: 400 });
  return respond(async () => {
    await removeFromWatchlist(user.id, asset.kind, asset.symbol);
    return { watched: false };
  });
};
