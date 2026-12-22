import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appHeaders } from '$lib/server/appFeed';
import { appAsset, nobody } from '$lib/server/appMarkets';
import { listCoins } from '$lib/server/markets/lists';

export const GET: RequestHandler = async ({ url }) => {
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40);
  const rows = await listCoins(q, nobody).catch(() => null);
  if (!rows) return json({ error: 'Crypto data is not available right now.' }, { status: 503 });
  return json({ rows: rows.map((r) => appAsset(r)), sectors: [], asOf: null }, { headers: appHeaders });
};
