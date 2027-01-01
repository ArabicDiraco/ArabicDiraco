import {
  getExplorerAlgorithm,
  getExplorerBlocks,
  getExplorerRecords,
  getExplorerStatus
} from '$lib/server/chatscan';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const [status, recordsPage, blocksPage, algorithm] = await Promise.all([
    getExplorerStatus(),
    getExplorerRecords({ limit: 24 }),
    getExplorerBlocks({ limit: 6 }),
    getExplorerAlgorithm()
  ]);

  return {
    status,
    records: recordsPage.records,
    recordsTotal: recordsPage.total,
    blocks: blocksPage.blocks,
    blocksTotal: blocksPage.total,
    algorithm
  };
};
