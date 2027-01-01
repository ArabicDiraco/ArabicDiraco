import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listPrivateMessages } from '$lib/server/telechainMessaging';

export const GET: RequestHandler = async ({ locals, params }) => {
  if (!locals.user) {
    return json({ error: 'Sign in with AUTHENTIC to view private messages.' }, { status: 401 });
  }
  const result = await listPrivateMessages(locals.user.id, params.conversationId);
  if (!result) {
    return json({ error: 'Private conversation not found.' }, { status: 404 });
  }
  return json(result);
};
