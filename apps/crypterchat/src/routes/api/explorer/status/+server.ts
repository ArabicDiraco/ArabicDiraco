import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { fetchExplorerStatus } from '$lib/server/explorerClient';

export const GET: RequestHandler = async () => {
  const status = await fetchExplorerStatus();
  return json(status);
};
