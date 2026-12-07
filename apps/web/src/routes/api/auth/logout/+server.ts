import { redirect, type RequestHandler } from '@sveltejs/kit';
import { logoutSession } from '$lib/server/siteAuth';

export const POST: RequestHandler = async ({ cookies, locals }) => {
  await logoutSession(locals.siteSessionToken);
  cookies.delete('arabicdiraco_site_session', { path: '/' });
  cookies.delete('arabicdiraco_access_token', { path: '/' });
  cookies.delete('arabicdiraco_refresh_token', { path: '/' });
  throw redirect(303, '/');
};
