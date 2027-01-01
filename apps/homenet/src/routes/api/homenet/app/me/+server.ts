import type { RequestHandler } from './$types';
import { deleteAccount, getOwnProfile } from '$lib/server/accountStore';
import { memberData, problem, reply } from '$lib/server/appMember';
import { saveProfileForm } from '$lib/server/profileForm';
import { endAuthenticSession } from '$lib/server/authenticSession';
import { ACCOUNT_CLOSED, requireProfile } from '$lib/server/session';

/** The signed-in member in the phone app; the site has the same under /account. */
export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) return problem(locals, 'Please sign in first.', 401);
  const profile = await getOwnProfile(locals.user);
  if (profile.banned) return problem(locals, ACCOUNT_CLOSED, 403);
  return reply(await memberData(locals.user, profile, locals.lang));
};

/** The profile form. */
export const POST: RequestHandler = async ({ locals, request }) => {
  const before = await requireProfile(locals);
  const error = await saveProfileForm(locals.user!, before, await request.formData());
  return error ? problem(locals, error) : reply({ ok: true });
};

/** Deletes the account with everything in it. */
export const DELETE: RequestHandler = async ({ cookies, locals }) => {
  const profile = await requireProfile(locals);
  await deleteAccount(locals.user!, profile);
  endAuthenticSession(cookies);
  return reply({ ok: true });
};
