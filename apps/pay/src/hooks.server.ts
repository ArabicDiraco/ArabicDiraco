import type { Handle } from '@sveltejs/kit';
import { checkGeoAccess } from '@arabicdiraco/geo-guard';
import { getSessionUser } from '$lib/server/session';

/** Who is signed in (through auth.diraco.com), for every page. */
export const handle: Handle = async ({ event, resolve }) => {
  const geo = await checkGeoAccess(event, {
    siteName: 'Diraco Pay',
    extraRegisterPaths: ['/onboarding', '/open-account', '/dashboard']
  });
  if (geo.blockedResponse) return geo.blockedResponse;

  event.locals.user = await getSessionUser(event.cookies).catch(() => null);
  const response = await resolve(event);
  response.headers.set('X-Diraco-Country', geo.country);
  response.headers.set('X-Diraco-Geo-Policy', geo.policy);
  return response;
};
