import type { Handle } from '@sveltejs/kit';
import { W1Client } from '@w1/sdk';

export const handle: Handle = async ({ event, resolve }) => {
  const apiUrl = process.env.INTERNAL_W1_API_URL || process.env.PUBLIC_W1_API_URL || 'http://localhost:5000';

  const accessToken = event.cookies.get('w1_access_token');
  const refreshToken = event.cookies.get('w1_refresh_token');

  // Initialize request-scoped W1Client using SvelteKit's event.fetch
  const w1 = new W1Client({
    baseUrl: apiUrl,
    accessToken,
    customFetch: event.fetch
  });

  event.locals.w1 = w1;
  event.locals.user = null;
  event.locals.accessToken = accessToken;

  if (accessToken) {
    try {
      const user = await w1.getMe();
      event.locals.user = user;
    } catch (err: unknown) {
      // If access token is expired/invalid and we have a refresh token, attempt refresh
      if (refreshToken) {
        try {
          const authRes = await w1.refreshToken({ refreshToken });
          if (authRes.accessToken) {
            event.cookies.set('w1_access_token', authRes.accessToken, {
              path: '/',
              httpOnly: true,
              sameSite: 'lax',
              secure: process.env.NODE_ENV === 'production',
              maxAge: 60 * 60 // 1 hour
            });
            if (authRes.refreshToken) {
              event.cookies.set('w1_refresh_token', authRes.refreshToken, {
                path: '/',
                httpOnly: true,
                sameSite: 'lax',
                secure: process.env.NODE_ENV === 'production',
                maxAge: 60 * 60 * 24 * 30 // 30 days
              });
            }
            w1.setAccessToken(authRes.accessToken);
            event.locals.accessToken = authRes.accessToken;
            event.locals.user = await w1.getMe();
          }
        } catch {
          // Refresh failed - clear stale cookies
          event.cookies.delete('w1_access_token', { path: '/' });
          event.cookies.delete('w1_refresh_token', { path: '/' });
          w1.setAccessToken(undefined);
          event.locals.accessToken = undefined;
        }
      } else {
        event.cookies.delete('w1_access_token', { path: '/' });
        w1.setAccessToken(undefined);
        event.locals.accessToken = undefined;
      }
    }
  }

  const response = await resolve(event);

  // Security Headers
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  return response;
};
