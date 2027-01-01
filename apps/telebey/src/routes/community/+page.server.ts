import type { PageServerLoad } from './$types';
import { listCommunityPosts } from '$lib/server/telebeySiteStore';
import {
  getTeleChainLiveSummary,
  listPrivateConversations,
  listPrivateDirectory
} from '$lib/server/telechainMessaging';

export const load: PageServerLoad = async ({ locals }) => {
  const [{ posts, topics, rooms, members }, chainSummary, privateConversations, privateDirectory] = await Promise.all([
    listCommunityPosts(locals.user?.id ?? null),
    getTeleChainLiveSummary(),
    locals.user ? listPrivateConversations(locals.user.id) : Promise.resolve([]),
    locals.user ? listPrivateDirectory(locals.user.id) : Promise.resolve([])
  ]);

  return {
    posts,
    topics,
    rooms,
    members,
    chainSummary,
    privateConversations,
    privateDirectory
  };
};
