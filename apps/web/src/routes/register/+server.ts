import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { safeRedirectPath } from '$lib/server/authFlow';

/**
 * Sign-up and sign-in are handled through AUTHENTIC at /auth.
 */
export const GET: RequestHandler = async ({ url }) => {
  const redirectTo = safeRedirectPath(url.searchParams.get('redirectTo') ?? url.searchParams.get('returnTo'));
  throw redirect(303, `/auth?redirectTo=${encodeURIComponent(redirectTo)}`);
};
