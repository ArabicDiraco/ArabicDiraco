import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchChatScan } from '$lib/server/chatscanEngine';

export const GET: RequestHandler = async ({ url }) => {
  const q = url.searchParams.get('q') || '';
  const data = await searchChatScan(q);
  return json(data);
};
