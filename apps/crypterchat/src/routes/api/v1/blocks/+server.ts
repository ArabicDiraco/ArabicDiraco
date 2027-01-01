import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getMergedBlocks } from '$lib/server/chatscanEngine';

export const GET: RequestHandler = async ({ url }) => {
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 20)));
  const blocks = await getMergedBlocks(limit);
  return json({ total: blocks.length, limit, blocks });
};
