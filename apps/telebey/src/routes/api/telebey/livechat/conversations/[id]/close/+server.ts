import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { closeConversation } from '$lib/server/slack/liveChat';

const TOKEN_COOKIE = 'telebey_lc_token';

/** Closes the visitor's current live chat session so they can start a new thread. */
export const POST: RequestHandler = async (event) => {
  const id = event.params.id;
  const token =
    event.request.headers.get('x-livechat-token')?.trim() ||
    event.cookies.get(TOKEN_COOKIE) ||
    '';
  const ok = await closeConversation(id, token, event.locals.user?.id ?? null);
  if (!ok) return json({ error: 'Conversation not found or access denied.' }, { status: 403 });
  return json({ ok: true });
};
