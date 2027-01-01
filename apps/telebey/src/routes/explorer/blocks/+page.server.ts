import { getExplorerBlocks, getExplorerStatus } from '$lib/server/chatscan';
import type { PageServerLoad } from './$types';

const PAGE_SIZE = 20;

export const load: PageServerLoad = async ({ url }) => {
  const rawOffset = Number.parseInt(url.searchParams.get('offset') ?? '0', 10);
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  const [status, page] = await Promise.all([
    getExplorerStatus(),
    getExplorerBlocks({ limit: PAGE_SIZE, offset })
  ]);

  return {
    status,
    blocks: page.blocks,
    total: page.total,
    offset,
    limit: PAGE_SIZE
  };
};
