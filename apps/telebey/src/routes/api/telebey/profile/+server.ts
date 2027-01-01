import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { runsCompany } from '$lib/server/business';
import { askToDelete, getUserProfile, saveUserProfile } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const [profile, runs] = await Promise.all([getUserProfile(locals.user), runsCompany(locals.user)]);
  // For the app, that shows the way to their company then.
  return json({ profile: { ...profile, runsCompany: runs } });
};

export const PATCH: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = await request.json();
    const profile = await saveUserProfile(locals.user, body);
    return json({ profile });
  } catch (err) {
    return sorry(err, 'Could not save profile.');
  }
};

/** Asks to delete the signed-in member's account. Admin finishes it under Customers. */
export const DELETE: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const { createdAt } = await askToDelete(locals.user);
    return json({ askedAt: createdAt }, { status: 202 });
  } catch (err) {
    return sorry(err, 'Could not send the request.');
  }
};
