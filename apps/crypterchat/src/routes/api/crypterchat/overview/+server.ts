import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/adminAccess';
import {
  DOC_CATALOG,
  getGlobals,
  listApiKeys,
  listApiLogs,
  listBlogPosts,
  listCaseStudies,
  listCommunityPosts,
  listServerConfigs
} from '$lib/server/crypterStore';
import { fetchExplorerStatus } from '$lib/server/explorerClient';

export const GET: RequestHandler = async ({ request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;

  const [explorerStatus] = await Promise.all([fetchExplorerStatus()]);
  const keys = listApiKeys();
  const servers = listServerConfigs();
  const posts = listCommunityPosts();
  const blog = listBlogPosts();
  const caseStudies = listCaseStudies();
  const logs = listApiLogs(undefined, 20);

  return json({
    counts: {
      apiKeys: keys.length,
      activeKeys: keys.filter((k) => k.status === 'active').length,
      servers: servers.length,
      onlineServers: servers.filter((s) => s.status === 'online').length,
      communityPosts: posts.length,
      communityComments: posts.reduce((acc, p) => acc + p.comments.length, 0),
      blogPosts: blog.length,
      caseStudies: caseStudies.length,
      docs: DOC_CATALOG.length,
      apiLogs: logs.length
    },
    globals: getGlobals(),
    explorer: explorerStatus,
    recentLogs: logs.slice(0, 10)
  });
};
