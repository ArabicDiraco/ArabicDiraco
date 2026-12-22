import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getUserProfile, saveUserProfile } from '$lib/server/telebeySiteStore';

export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const profile = await getUserProfile(locals.user);
  return json({ profile });
};

export const PATCH: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = await request.json();
    const profile = await saveUserProfile(locals.user, body);
    return json({ profile });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not save profile.' }, { status: 400 });
  }
};
