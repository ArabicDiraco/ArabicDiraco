import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getBlockByHeightOrHash } from '$lib/server/chatscanEngine';

export const GET: RequestHandler = async ({ params }) => {
  const data = await getBlockByHeightOrHash(params.id);
  if (!data) {
    return json({ error: 'block_not_found', id: params.id }, { status: 404 });
  }
  return json(data);
};
