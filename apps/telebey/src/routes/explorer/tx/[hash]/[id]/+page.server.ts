import { error } from '@sveltejs/kit';
import { getExplorerRecord, getExplorerStatus } from '$lib/server/chatscan';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
  const [status, record] = await Promise.all([
    getExplorerStatus(),
    getExplorerRecord(params.hash, params.id)
  ]);

  if (!record) {
    throw error(404, `No message record indexed at ${params.hash}/${params.id}.`);
  }

  return {
    status,
    record
  };
};
