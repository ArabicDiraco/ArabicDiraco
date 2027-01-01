import type { PageServerLoad } from './$types';
import {
  fetchExplorerBlocks,
  fetchExplorerRecords,
  fetchExplorerStatus
} from '$lib/server/explorerClient';

export const load: PageServerLoad = async () => {
  const [status, recData, blocks] = await Promise.all([
    fetchExplorerStatus(),
    fetchExplorerRecords(30, 0),
    fetchExplorerBlocks(20)
  ]);
  return {
    status,
    records: recData.records,
    blocks
  };
};
