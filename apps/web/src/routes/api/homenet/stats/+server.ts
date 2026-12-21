import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getHomeNetStats } from '$lib/server/homenetStore';

export const GET: RequestHandler = async () => {
  const stats = await getHomeNetStats();
  return json(stats, { headers: { 'cache-control': 'no-store' } });
};
