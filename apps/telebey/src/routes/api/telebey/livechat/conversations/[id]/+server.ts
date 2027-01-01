import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listConversationMessages, verifyConversationAccess } from '$lib/server/slack/liveChat';

const TOKEN_COOKIE = 'telebey_lc_token';

/** Fetches ordered messages for the visitor's own live chat conversation. */
export const GET: RequestHandler = async (event) => {
  const id = event.params.id;
  const token =
    event.request.headers.get('x-livechat-token')?.trim() ||
    event.url.searchParams.get('token')?.trim() ||
    event.cookies.get(TOKEN_COOKIE) ||
    '';

  const conv = await verifyConversationAccess(id, token, event.locals.user?.id ?? null);
  if (!conv) return json({ error: 'Conversation not found or access denied.' }, { status: 403 });

  const sinceSeq = Math.max(0, Number(event.url.searchParams.get('sinceSeq') || 0) || 0);
  const messages = await listConversationMessages(conv.id, sinceSeq);
  return json({
    conversation: {
      id: conv.id,
      visitorName: conv.visitorName,
      status: conv.status,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt
    },
    messages
  });
};
