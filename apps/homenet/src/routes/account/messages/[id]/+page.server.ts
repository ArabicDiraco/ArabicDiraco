import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { translate } from '$lib/i18n';
import { openConversation, sendMessage, sendProblem, setBlocked } from '$lib/server/accountStore';
import { getPropertyFor } from '$lib/server/homenetStore';
import { localizeProperty } from '$lib/server/localize';
import { requireProfile } from '$lib/server/session';

async function open(locals: App.Locals, id: string) {
  const profile = await requireProfile(locals);
  const chat = await openConversation(profile.id, id);
  if (!chat) error(404, translate(locals.lang, 'This conversation does not exist.'));
  return { profile, chat };
}

export const load: PageServerLoad = async ({ locals, params, depends }) => {
  depends('homenet:chat');
  const { profile, chat } = await open(locals, params.id);
  const property = await getPropertyFor(chat.conversation.propertyId, profile.id);
  return { ...chat, property: property && localizeProperty(property, locals.lang) };
};

export const actions: Actions = {
  send: async ({ locals, params, request }) => {
    const profile = await requireProfile(locals);
    const body = String((await request.formData()).get('body') ?? '');
    const result = await sendMessage(profile.id, params.id, body);
    if (!result.ok) return fail(400, { error: translate(locals.lang, sendProblem(result.reason)), body });
  },
  block: async ({ locals, params }) => {
    const { profile, chat } = await open(locals, params.id);
    await setBlocked(profile.id, chat.conversation.other.id, true);
  },
  unblock: async ({ locals, params }) => {
    const { profile, chat } = await open(locals, params.id);
    await setBlocked(profile.id, chat.conversation.other.id, false);
  }
};
