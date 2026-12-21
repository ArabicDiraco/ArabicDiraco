import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { safeRedirectPath } from '$lib/server/authFlow';

/** Sign-in opens the AUTHENTIC sign-in page at /auth. */
export const GET: RequestHandler = async ({ url }) => {
  const redirectTo = safeRedirectPath(url.searchParams.get('redirectTo') ?? url.searchParams.get('returnTo'));
  throw redirect(303, `/auth?redirectTo=${encodeURIComponent(redirectTo)}`);
};
