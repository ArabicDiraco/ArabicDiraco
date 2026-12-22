import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { SECTORS } from '$lib/markets/catalog';
import { appHeaders } from '$lib/server/appFeed';
import { appAsset, nobody } from '$lib/server/appMarkets';
import { listStocks } from '$lib/server/markets/lists';
import { stocksAvailable } from '$lib/server/markets/stocks';

export const GET: RequestHandler = async ({ url }) => {
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40);
  if (!stocksAvailable()) return json({ error: 'Stock data is not available right now.' }, { status: 503 });
  const list = await listStocks(q, '', nobody).catch(() => null);
  if (!list) return json({ error: 'Stock data is not available right now.' }, { status: 503 });
  return json({ rows: list.rows.map((r) => appAsset(r)), sectors: SECTORS, asOf: list.asOf }, { headers: appHeaders });
};
