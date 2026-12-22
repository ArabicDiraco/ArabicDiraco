import type { Actions, PageServerLoad } from './$types';
import { listBlocked, listConversations, setBlocked } from '$lib/server/accountStore';
import { requireProfile } from '$lib/server/session';

export const load: PageServerLoad = async ({ locals, depends }) => {
  depends('homenet:chat');
  const profile = await requireProfile(locals);
  const [conversations, blocked] = await Promise.all([listConversations(profile.id), listBlocked(profile.id)]);
  return { conversations, blocked };
};

export const actions: Actions = {
  unblock: async ({ locals, request }) => {
    const profile = await requireProfile(locals);
    await setBlocked(profile.id, String((await request.formData()).get('id') ?? ''), false);
  }
};
