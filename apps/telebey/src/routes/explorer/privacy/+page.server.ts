import { getExplorerAlgorithm, getExplorerStatus } from '$lib/server/chatscan';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const [status, algorithm] = await Promise.all([getExplorerStatus(), getExplorerAlgorithm()]);
  return {
    status,
    algorithm
  };
};
