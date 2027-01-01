import type { RequestHandler } from './$types';
import { openConversation, sendMessage, sendProblem } from '$lib/server/accountStore';
import { problem, reply } from '$lib/server/appMember';
import { requireProfile } from '$lib/server/session';

/** One conversation, marked as read. */
export const GET: RequestHandler = async ({ locals, params }) => {
  const me = await requireProfile(locals);
  const chat = await openConversation(me.id, params.id);
  return chat ? reply(chat) : problem(locals, 'This conversation does not exist.', 404);
};

export const POST: RequestHandler = async ({ locals, params, request }) => {
  const me = await requireProfile(locals);
  const input = await request.json().catch(() => null);
  const result = await sendMessage(me.id, params.id, String(input?.body ?? ''));
  return result.ok ? reply({ ok: true }, 201) : problem(locals, sendProblem(result.reason));
};
