import type { PageServerLoad } from './$types';
import { listMessages } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) return { messages: [] };
  const messages = await listMessages({ userId: locals.user.id, email: locals.user.email });
  return { messages };
};
