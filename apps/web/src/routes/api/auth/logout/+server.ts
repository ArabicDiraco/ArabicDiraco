import { redirect, type RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = async ({ locals, cookies }) => {
  if (locals.w1 && locals.accessToken) {
    try {
      await locals.w1.logout();
    } catch {
      // Best effort logout on backend
    }
  }

  cookies.delete('w1_access_token', { path: '/' });
  cookies.delete('w1_refresh_token', { path: '/' });

  throw redirect(303, '/');
};
