import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { registerSiteUser, sessionCookieOptions, SiteAuthError } from '$lib/server/siteAuth';

export const load: PageServerLoad = async ({ locals, url }) => {
  const redirectTo = url.searchParams.get('redirectTo') || '/';
  if (locals.user) {
    throw redirect(303, redirectTo);
  }
  return { redirectTo };
};

export const actions: Actions = {
  default: async ({ request, cookies, url }) => {
    const formData = await request.formData();
    const email = formData.get('email')?.toString()?.trim();
    const password = formData.get('password')?.toString();
    const username = formData.get('username')?.toString()?.trim();
    const displayName = formData.get('displayName')?.toString()?.trim() || username;
    const redirectTo = url.searchParams.get('redirectTo') || '/';

    if (!email || !password || !username) {
      return fail(400, {
        error: 'Please fill in all required fields.',
        email: email || '',
        username: username || '',
        displayName: displayName || ''
      });
    }

    try {
      const { sessionToken } = await registerSiteUser({
        email,
        username,
        password,
        displayName: displayName || username
      });
      cookies.set('arabicdiraco_site_session', sessionToken, sessionCookieOptions());
      cookies.delete('arabicdiraco_access_token', { path: '/' });
      cookies.delete('arabicdiraco_refresh_token', { path: '/' });
    } catch (err: unknown) {
      if (err instanceof SiteAuthError) {
        return fail(err.status, {
          error: err.message,
          email,
          username,
          displayName
        });
      }
      return fail(500, {
        error: 'An unexpected error occurred during registration. Please try again.',
        email,
        username,
        displayName
      });
    }

    throw redirect(303, redirectTo);
  }
};
