import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listConversationMessages, liveChatEventStream, verifyConversationAccess } from '$lib/server/slack/liveChat';

const TOKEN_COOKIE = 'telebey_lc_token';

/** Server-Sent Events (SSE) stream pushing Slack agent replies live into the visitor's browser chat. */
export const GET: RequestHandler = async (event) => {
  const id = event.params.id;
  const token =
    event.request.headers.get('x-livechat-token')?.trim() ||
    event.url.searchParams.get('token')?.trim() ||
    event.cookies.get(TOKEN_COOKIE) ||
    '';

  const conv = await verifyConversationAccess(id, token, event.locals.user?.id ?? null);
  if (!conv) return json({ error: 'Conversation not found or access denied.' }, { status: 403 });

  const lastEventId = Number(event.request.headers.get('last-event-id') || 0) || 0;
  const sinceParam = Number(event.url.searchParams.get('sinceSeq') || 0) || 0;
  const sinceSeq = Math.max(0, lastEventId, sinceParam);
  const backlog = sinceSeq > 0 ? await listConversationMessages(conv.id, sinceSeq) : [];

  return liveChatEventStream(conv.id, backlog);
};
