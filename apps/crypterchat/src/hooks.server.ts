import type { Handle } from '@sveltejs/kit';
import { checkGeoAccess } from '@arabicdiraco/geo-guard';
import { getAuthenticSessionUser, siteUrl } from '$lib/server/authenticSession';
import { getWalletSessionUser } from '$lib/server/walletSession';

export const handle: Handle = async ({ event, resolve }) => {
  const geo = await checkGeoAccess(event, { siteName: 'CrypterChat' });
  if (geo.blockedResponse) return geo.blockedResponse;

  event.locals.country = geo.country;
  event.locals.user =
    getWalletSessionUser(event.cookies) || getAuthenticSessionUser(event.cookies);

  const response = await resolve(event);
  response.headers.set('x-diraco-country', geo.country);
  response.headers.set('x-diraco-geo-policy', geo.policy);
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('x-frame-options', 'SAMEORIGIN');
  response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  if (siteUrl().startsWith('https://')) {
    response.headers.set('strict-transport-security', 'max-age=15552000');
  }
  return response;
};
