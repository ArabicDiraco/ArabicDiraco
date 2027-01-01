import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchExplorer } from '$lib/server/explorerClient';

export const GET: RequestHandler = async ({ url }) => {
  const q = url.searchParams.get('q') || '';
  const data = await searchExplorer(q);
  return json(data);
};
