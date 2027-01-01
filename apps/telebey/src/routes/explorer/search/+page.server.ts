import { getExplorerStatus, searchExplorer } from '$lib/server/chatscan';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
  const q = (url.searchParams.get('q') ?? '').trim();
  const [status, result] = await Promise.all([getExplorerStatus(), searchExplorer(q)]);

  return {
    status,
    result
  };
};
