import { error } from '@sveltejs/kit';
import { getExplorerBlock, getExplorerStatus } from '$lib/server/chatscan';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
  const [status, result] = await Promise.all([getExplorerStatus(), getExplorerBlock(params.id)]);
  if (!result) throw error(404, `No block indexed at ${params.id}.`);

  return {
    status,
    block: result.block,
    records: result.records
  };
};
