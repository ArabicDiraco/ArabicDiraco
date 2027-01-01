import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { sendVisitorMessage } from '$lib/server/slack/liveChat';
import { sorry } from '$lib/server/sorry';

const TOKEN_COOKIE = 'telebey_lc_token';

/** Visitor sends a live chat message -> creates/appends to a dedicated Slack thread. */
export const POST: RequestHandler = async (event) => {
  if (tooMany(event, 'livechat_msg', 30)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const body = (await event.request.json().catch(() => ({}))) as Record<string, unknown>;
    const visitorToken =
      event.request.headers.get('x-livechat-token')?.trim() ||
      String(body.visitorToken ?? '').trim() ||
      event.cookies.get(TOKEN_COOKIE) ||
      '';

    const result = await sendVisitorMessage({
      conversationId: String(body.conversationId ?? '').trim() || undefined,
      visitorToken,
      userId: event.locals.user?.id ?? null,
      visitorName: String(body.name || event.locals.user?.displayName || '').trim(),
      visitorEmail: String(body.email || event.locals.user?.email || '').trim(),
      pageUrl: String(body.pageUrl ?? '').trim(),
      body: String(body.message ?? ''),
      clientMsgId: String(event.request.headers.get('idempotency-key') || body.clientMsgId || '').trim()
    });

    if (result.visitorToken) {
      event.cookies.set(TOKEN_COOKIE, result.visitorToken, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: event.url.protocol === 'https:',
        maxAge: 60 * 60 * 24 * 30
      });
    }

    return json(
      {
        conversation: {
          id: result.conversation.id,
          visitorName: result.conversation.visitorName,
          status: result.conversation.status,
          createdAt: result.conversation.createdAt,
          updatedAt: result.conversation.updatedAt
        },
        ...(result.visitorToken ? { visitorToken: result.visitorToken } : {}),
        message: result.message,
        duplicate: result.duplicate,
        slack: result.slack
      },
      { status: result.duplicate ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_CONVERSATION') {
      return json({ error: 'Conversation not found or access denied.' }, { status: 403 });
    }
    return sorry(err, 'Could not send chat message.');
  }
};
