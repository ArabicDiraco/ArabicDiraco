import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getBlockByHeightOrHash } from '$lib/server/chatscanEngine';

export const load: PageServerLoad = async ({ params }) => {
  const data = await getBlockByHeightOrHash(params.id);
  if (!data) throw error(404, 'CDCI X11 block not found');
  return data;
};
