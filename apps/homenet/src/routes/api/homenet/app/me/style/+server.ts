import type { RequestHandler } from './$types';
import { parseHomeStyle } from '$lib/homeStyle';
import { saveHomeStyle } from '$lib/server/accountStore';
import { reply } from '$lib/server/appMember';
import { requireProfile } from '$lib/server/session';

/** The member's own home page; `null` goes back to the site's style. */
export const POST: RequestHandler = async ({ locals, request }) => {
  const me = await requireProfile(locals);
  const input = await request.json().catch(() => null);
  await saveHomeStyle(me.id, input && parseHomeStyle(input));
  return reply({ ok: true });
};
