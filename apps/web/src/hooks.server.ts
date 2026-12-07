import type { Handle } from '@sveltejs/kit';
import { ArabicDiracoClient } from '@arabicdiraco/sdk';
import { getUserBySession } from '$lib/server/siteAuth';
import { ensureSiteSchema, isTursoConfigured } from '$lib/server/turso';

export const handle: Handle = async ({ event, resolve }) => {
  const apiUrl = process.env.INTERNAL_ARABICDIRACO_API_URL || process.env.PUBLIC_ARABICDIRACO_API_URL || 'http://localhost:5000';

  if (isTursoConfigured()) {
    await ensureSiteSchema().catch(() => {
      // Login will surface a configuration error if Turso is unreachable.
    });
  }

  const arabicdiraco = new ArabicDiracoClient({
    baseUrl: apiUrl,
    customFetch: event.fetch
  });

  event.locals.arabicdiraco = arabicdiraco;
  event.locals.user = null;
  event.locals.accessToken = undefined;
  event.locals.siteSessionToken = event.cookies.get('arabicdiraco_site_session');

  if (event.locals.siteSessionToken) {
    try {
      event.locals.user = await getUserBySession(event.locals.siteSessionToken);
      if (!event.locals.user) {
        event.cookies.delete('arabicdiraco_site_session', { path: '/' });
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
