import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loginSiteUser, sessionCookieOptions, SiteAuthError } from '$lib/server/siteAuth';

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
    const redirectTo = url.searchParams.get('redirectTo') || '/';

    if (!email || !password) {
      return fail(400, {
        error: 'Please provide both email and password.',
        email: email || ''
      });
    }

    try {
      const { sessionToken } = await loginSiteUser(email, password);
      cookies.set('arabicdiraco_site_session', sessionToken, sessionCookieOptions());
      cookies.delete('arabicdiraco_access_token', { path: '/' });
      cookies.delete('arabicdiraco_refresh_token', { path: '/' });
    } catch (err: unknown) {
      if (err instanceof SiteAuthError) {
        return fail(err.status, {
          error: err.message,
          email
        });
      }
      return fail(500, {
        error: 'An unexpected error occurred during sign in. Please try again.',
        email
      });
    }

    throw redirect(303, redirectTo);
  }
};
