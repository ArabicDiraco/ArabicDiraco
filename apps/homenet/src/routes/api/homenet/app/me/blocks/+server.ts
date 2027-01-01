import type { RequestHandler } from './$types';
import { getPublicProfile, setBlocked } from '$lib/server/accountStore';
import { problem, reply } from '$lib/server/appMember';
import { requireProfile } from '$lib/server/session';

/** `{id, blocked}`: block a member, or undo it. */
export const POST: RequestHandler = async ({ locals, request }) => {
  const me = await requireProfile(locals);
  const input = await request.json().catch(() => null);
  const other = await getPublicProfile(String(input?.id ?? ''));
  if (!other) return problem(locals, 'Seller not found', 404);
  await setBlocked(me.id, other.id, input.blocked === true);
  return reply({ ok: true });
};
