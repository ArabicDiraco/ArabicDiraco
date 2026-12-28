import type { Handle } from '@sveltejs/kit';
import { siteOrigin } from '$lib/server/siteOrigin';
import { checkGeoAccess } from '@arabicdiraco/geo-guard';
import { siteContent } from '$lib/server/content';
import { getAppSession, SESSION_COOKIE } from '$lib/server/appSession';
import { getAuthenticSessionUser } from '$lib/server/authenticSession';
import { secureCookies } from '$lib/server/centralAuth';
import { keepPage } from '$lib/server/pageCache';
import { isTrustedOrigin } from '$lib/server/trustedOrigins';
import { ensureSiteSchema, isTursoConfigured } from '$lib/server/turso';
import { homenetClosed } from '$lib/server/homenetAccess';
import { ensureProfile, withSiteProfile } from '$lib/server/siteProfile';

export const handle: Handle = async ({ event, resolve }) => {
  // Netlify knows the country itself, so no other company has to be asked about the visitor's address.
  const host = event.platform?.context;
  const geo = await checkGeoAccess(event, { siteName: 'Arabic Diraco', ...(host && { hostCountry: host.geo?.country?.code ?? null }) });
  if (geo.blockedResponse) return geo.blockedResponse;

  if (/^\/banking(\/|$)/.test(event.url.pathname)) {
    return new Response(null, { status: 308, headers: { location: `/Banking${event.url.pathname.slice(8)}${event.url.search}` } });
  }

  const reqOrigin = event.request.headers.get('origin');
  const safeCors = event.url.pathname.startsWith('/api/homenet/') && isTrustedOrigin(reqOrigin);
  if (safeCors && event.request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': reqOrigin!,
        'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'access-control-allow-headers': 'Content-Type, Authorization',
        'access-control-allow-credentials': 'true',
        vary: 'Origin'
      }
    });
  }
  if (homenetClosed(event.route.id, event.request.method, event.url.searchParams)) {
    return new Response(JSON.stringify({ error: 'Only administrators can do this, in Admin.' }), {
      status: 403,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
    });
  }

  if (isTursoConfigured()) {
    await ensureSiteSchema().catch(() => {
      // Sign-in reports the problem if Turso is unreachable.
    });
  }

  const arabicdiraco = siteContent(event.fetch);

  event.locals.arabicdiraco = arabicdiraco;
  event.locals.user = null;
  event.locals.accessToken = undefined;
  event.locals.apiNote = null;
  event.locals.siteSessionToken = event.cookies.get(SESSION_COOKIE);

  // Sessions of the former local login are no longer valid; users sign in centrally.
  if (event.cookies.get('arabicdiraco_site_session')) {
    event.cookies.delete('arabicdiraco_site_session', { path: '/', secure: secureCookies() });
  }

  if (event.locals.siteSessionToken) {
    try {
      const session = await getAppSession(event.locals.siteSessionToken);
      event.locals.user = session?.user ?? null;
      if (session) {
        // API calls made by this server on the person's behalf; the token never goes to the browser.
        event.locals.accessToken = session.apiAccessToken;
        event.locals.apiNote = session.apiNote;
        if (session.apiAccessToken) arabicdiraco.setAccessToken(session.apiAccessToken);
      }
      if (event.locals.user) {
        // the site profile decides the username and name shown on this website
        const profile = await ensureProfile(event.locals.user).catch(() => null);
        event.locals.user = withSiteProfile(event.locals.user, profile);
      } else {
        event.cookies.delete(SESSION_COOKIE, { path: '/', secure: secureCookies() });
        event.locals.siteSessionToken = undefined;
      }
    } catch {
      event.locals.user = null;
    }
  }

  // Primary "Log in with AUTHENTIC" encrypted cookie session (works standalone without Turso).
  if (!event.locals.user) {
    const authenticUser = await getAuthenticSessionUser(event.cookies);
    if (authenticUser) {
      event.locals.user = authenticUser;
      if (isTursoConfigured()) {
        const profile = await ensureProfile(authenticUser).catch(() => null);
        event.locals.user = withSiteProfile(authenticUser, profile);
      }
    }
  }

  const response = await resolve(event);

  if (safeCors && reqOrigin) {
    response.headers.set('Access-Control-Allow-Origin', reqOrigin);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.append('Vary', 'Origin');
  }

  response.headers.set('X-Diraco-Country', geo.country);
  response.headers.set('X-Diraco-Geo-Policy', geo.policy);
  // Search engines list the website under its main address only, not a test version or a second address of it.
  if (event.url.origin !== siteOrigin(event.url)) response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (host) {
    await keepPage({
      route: event.route.id,
      method: event.request.method,
      signedIn: !!event.locals.user || !!event.locals.siteSessionToken,
      dataOnly: event.isDataRequest,
      response
    });
  }

  return response;
};
