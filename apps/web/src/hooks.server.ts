import type { Handle } from '@sveltejs/kit';
import { W1Client } from '@w1/sdk';
import { getSessionUser, SESSION_COOKIE } from '$lib/server/appSession';
import { secureCookies } from '$lib/server/centralAuth';
import { ensureSiteSchema, isTursoConfigured } from '$lib/server/turso';

export const handle: Handle = async ({ event, resolve }) => {
  const apiUrl = process.env.INTERNAL_W1_API_URL || process.env.PUBLIC_W1_API_URL || 'http://localhost:5000';

  if (isTursoConfigured()) {
    await ensureSiteSchema().catch(() => {
      // Sign-in reports the problem if Turso is unreachable.
    });
  }

  const w1 = new W1Client({
    baseUrl: apiUrl,
    customFetch: event.fetch
  });

  event.locals.w1 = w1;
  event.locals.user = null;
  event.locals.accessToken = undefined;
  event.locals.siteSessionToken = event.cookies.get(SESSION_COOKIE);

  // Sessions of the former local login are no longer valid; users sign in centrally.
  if (event.cookies.get('w1_site_session')) {
    event.cookies.delete('w1_site_session', { path: '/', secure: secureCookies() });
  }

  if (event.locals.siteSessionToken) {
    try {
      event.locals.user = await getSessionUser(event.locals.siteSessionToken);
      if (!event.locals.user) {
        event.cookies.delete(SESSION_COOKIE, { path: '/', secure: secureCookies() });
        event.locals.siteSessionToken = undefined;
      }
    } catch {
      event.locals.user = null;
    }
  }

  const response = await resolve(event);

  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  return response;
};
