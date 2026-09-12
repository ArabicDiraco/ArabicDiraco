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
    const redirectTo = url.searchParams.get('redirectTo') || '/';

    if (!email || !password) {
      return fail(400, {
        error: 'Please provide both email and password.',
        email: email || ''
      });
    }

    try {
      const authRes = await locals.w1.login({ email, password });

      if (authRes.accessToken) {
        cookies.set('w1_access_token', authRes.accessToken, {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          maxAge: 60 * 60 // 1 hour
        });
      }

      if (authRes.refreshToken) {
        cookies.set('w1_refresh_token', authRes.refreshToken, {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          maxAge: 60 * 60 * 24 * 30 // 30 days
        });
      }
    } catch (err: unknown) {
      if (err instanceof W1ApiError) {
        return fail(err.statusCode, {
          error: err.payload.message || 'Invalid email or password.',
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
