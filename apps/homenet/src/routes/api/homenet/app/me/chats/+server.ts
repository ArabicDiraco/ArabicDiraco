import type { RequestHandler } from './$types';
import { sendProblem, startConversation } from '$lib/server/accountStore';
import { problem, reply } from '$lib/server/appMember';
import { chatPartner } from '$lib/server/contact';
import { getPropertyFor } from '$lib/server/homenetStore';
import { requireProfile } from '$lib/server/session';

/** First message about a home: `{propertyId, body}`. */
export const POST: RequestHandler = async ({ locals, request }) => {
  const me = await requireProfile(locals);
  const input = await request.json().catch(() => null);
  const property = await getPropertyFor(String(input?.propertyId ?? ''), me.id);
  const partner = property && chatPartner(property, me.id);
  if (!property || !partner) return problem(locals, 'Property not found', 404);
  const result = await startConversation(me.id, property, partner, String(input?.body ?? ''));
  return result.ok ? reply({ id: result.conversationId }, 201) : problem(locals, sendProblem(result.reason));
};
