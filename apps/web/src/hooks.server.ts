import type { Handle } from '@sveltejs/kit';
import { ArabicDiracoClient } from '@arabicdiraco/sdk';
import { getAppSession, SESSION_COOKIE } from '$lib/server/appSession';
import { getAuthenticSessionUser } from '$lib/server/authenticSession';
import { secureCookies } from '$lib/server/centralAuth';
import { ensureSiteSchema, isTursoConfigured } from '$lib/server/turso';
import { ensureProfile, withSiteProfile } from '$lib/server/siteProfile';

export const handle: Handle = async ({ event, resolve }) => {
  if (event.url.pathname === '/banking') {
    return new Response(null, { status: 308, headers: { location: `/Banking${event.url.search}` } });
  }
  const apiUrl = process.env.INTERNAL_ARABICDIRACO_API_URL || process.env.PUBLIC_ARABICDIRACO_API_URL || 'http://localhost:5000';

  if (isTursoConfigured()) {
    await ensureSiteSchema().catch(() => {
      // Sign-in reports the problem if Turso is unreachable.
    });
  }

  const arabicdiraco = new ArabicDiracoClient({
    baseUrl: apiUrl,
    customFetch: event.fetch
  });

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
    const authenticUser = getAuthenticSessionUser(event.cookies);
    if (authenticUser) {
      event.locals.user = authenticUser;
      if (isTursoConfigured()) {
        const profile = await ensureProfile(authenticUser).catch(() => null);
        event.locals.user = withSiteProfile(authenticUser, profile);
      }
    }
  }

  const response = await resolve(event);

  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  return response;
};
