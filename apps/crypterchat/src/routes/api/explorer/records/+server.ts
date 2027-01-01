import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { fetchExplorerRecords } from '$lib/server/explorerClient';

export const GET: RequestHandler = async ({ url }) => {
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 30)));
  const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));
  const data = await fetchExplorerRecords(limit, offset);
  return json(data);
};
