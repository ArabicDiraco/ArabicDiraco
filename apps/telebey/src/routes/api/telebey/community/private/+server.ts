import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { sorry } from '$lib/server/sorry';
import {
  getTeleChainLiveSummary,
  listPrivateConversations,
  listPrivateDirectory,
  sendPrivateMessage
} from '$lib/server/telechainMessaging';

export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to use private TeleChain messaging.' }, { status: 401 });
  }
  const [conversations, directory, chain] = await Promise.all([
    listPrivateConversations(locals.user.id),
    listPrivateDirectory(locals.user.id),
    getTeleChainLiveSummary()
  ]);
  return json({ conversations, directory, chain });
};

export const POST: RequestHandler = async (event) => {
  const { request, locals } = event;
  if (!locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to send private encrypted messages.' }, { status: 401 });
  }
  if (tooMany(event, 'community-dm', 40)) {
    return json({ error: TOO_MANY }, { status: 429 });
  }
  try {
    const body = await request.json();
    const result = await sendPrivateMessage({
      senderId: locals.user.id,
      senderName: locals.user.displayName || locals.user.username,
      recipientId: String(body.recipientId ?? ''),
      recipientName: typeof body.recipientName === 'string' ? body.recipientName : undefined,
      content: String(body.content ?? '')
    });
    return json(result, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not send encrypted message over TeleChain.');
  }
};
