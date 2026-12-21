import { redirect, type RequestHandler } from '@sveltejs/kit';
import { endAppSession, SESSION_COOKIE } from '$lib/server/appSession';
import { endAuthenticSession } from '$lib/server/authenticSession';
import { centralAuth, isCentralAuthConfigured, secureCookies, siteUrl } from '$lib/server/centralAuth';

/**
 * Sign out: ends both the AUTHENTIC cookie session and any central-auth session.
 */
export const POST: RequestHandler = async ({ cookies, locals }) => {
  endAuthenticSession(cookies);
  await endAppSession(locals.siteSessionToken).catch(() => {});
  cookies.delete(SESSION_COOKIE, { path: '/', secure: secureCookies() });

  if (locals.siteSessionToken && isCentralAuthConfigured()) {
    throw redirect(303, centralAuth().createLogoutUrl(`${siteUrl()}/`));
  }
  throw redirect(303, '/');
};
