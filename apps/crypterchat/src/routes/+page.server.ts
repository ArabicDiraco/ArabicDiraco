import type { PageServerLoad } from './$types';
import { listBlogPosts, listCaseStudies } from '$lib/server/crypterStore';
import { fetchExplorerRecords, fetchExplorerStatus } from '$lib/server/explorerClient';

export const load: PageServerLoad = async () => {
  const [explorerStatus, recData] = await Promise.all([
    fetchExplorerStatus(),
    fetchExplorerRecords(5, 0)
  ]);
  return {
    caseStudies: listCaseStudies(),
    latestBlog: listBlogPosts().slice(0, 3),
    explorerStatus,
    recentRecords: recData.records
  };
};
