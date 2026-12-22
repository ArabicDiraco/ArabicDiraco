import { json, type Handle } from '@sveltejs/kit';
import { checkGeoAccess } from '@arabicdiraco/geo-guard';
import { getAuthenticSessionUser } from '$lib/server/authenticSession';
import { ADMIN_PROBLEMS, checkAdmin, needsAdmin } from '$lib/server/adminAccess';

export const handle: Handle = async ({ event, resolve }) => {
  const geo = await checkGeoAccess(event, { siteName: 'Telebey' });
  if (geo.blockedResponse) return geo.blockedResponse;

  event.locals.user = getAuthenticSessionUser(event.cookies);

  if (needsAdmin(event.route.id, event.request.method, event.url.searchParams)) {
    const verdict = await checkAdmin(event.request.headers.get('authorization'));
    if (verdict !== 200) {
      return json(
        { error: ADMIN_PROBLEMS[verdict] },
        { status: verdict, headers: { 'cache-control': 'no-store' } }
      );
    }
  }

  const response = await resolve(event);
  response.headers.set('X-Diraco-Country', geo.country);
  response.headers.set('X-Diraco-Geo-Policy', geo.policy);
  return response;
};
