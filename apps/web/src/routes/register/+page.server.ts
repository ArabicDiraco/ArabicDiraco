import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { W1ApiError } from '@w1/sdk';

export const load: PageServerLoad = async ({ locals, url }) => {
  const redirectTo = url.searchParams.get('redirectTo') || '/';
  if (locals.user) {
    throw redirect(303, redirectTo);
  }
  return { redirectTo };
};

export const actions: Actions = {
  default: async ({ request, locals, cookies, url }) => {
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
      const authRes = await locals.w1.register({
        email,
        password,
        username,
        displayName: displayName || username
      });

      if (authRes.accessToken) {
        cookies.set('w1_access_token', authRes.accessToken, {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          maxAge: 60 * 60
        });
      }

      if (authRes.refreshToken) {
        cookies.set('w1_refresh_token', authRes.refreshToken, {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          maxAge: 60 * 60 * 24 * 30
        });
      }
    } catch (err: unknown) {
      if (err instanceof W1ApiError) {
        return fail(err.statusCode, {
          error: err.payload.message || 'Registration failed. Please check your details.',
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
