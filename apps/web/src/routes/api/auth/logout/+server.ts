import { redirect, type RequestHandler } from '@sveltejs/kit';
import { logoutSession } from '$lib/server/siteAuth';

export const POST: RequestHandler = async ({ cookies, locals }) => {
  await logoutSession(locals.siteSessionToken);
  cookies.delete('w1_site_session', { path: '/' });
  cookies.delete('w1_access_token', { path: '/' });
  cookies.delete('w1_refresh_token', { path: '/' });
  throw redirect(303, '/');
};
