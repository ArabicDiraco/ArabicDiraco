import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, keepUnlocked, linkCookie, no } from '$lib/server/cloudDoor';
import { unlockPublicShare } from '$lib/server/cloudStore';
import { TOO_MANY, tooMany, tooManyBy } from '$lib/server/limit';

/** `hash` is the secret part of the link. */
export const POST: RequestHandler = async (event) => {
  const link = event.params.hash;
  const password = String((await bodyOf(event)).password ?? '');
  if (!password) return no('Type the password first.');
  if (tooMany(event, `cloud password ${link}`, 10) || tooManyBy(link, 'cloud password', 100)) return no(TOO_MANY, 429);
  const ticket = await unlockPublicShare(link, password);
  if (!ticket) return no('That isn’t the right password.', 401);
  keepUnlocked(event, linkCookie(link), ticket);
  return json({ ok: true });
};
