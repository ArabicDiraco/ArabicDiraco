import { redirect, type Handle } from '@sveltejs/kit';
import { ACCESS, REFRESH, USER, clearSession, refresh, storeSession } from '$lib/server/session';
import { tokenExpiresAt } from '$lib/server/api';
import type { Lang } from '$lib/i18n';

const OPEN = ['/login', '/healthz', '/prefs'];

export const handle: Handle = async ({ event, resolve }) => {
  const lang: Lang = event.cookies.get('bk_lang') === 'ar' ? 'ar' : 'en';
  const theme = event.cookies.get('bk_theme') === 'dark' ? 'dark' : 'light';
  event.locals.lang = lang;
  event.locals.theme = theme;

  const secure = event.url.protocol === 'https:';
  let token = event.cookies.get(ACCESS) ?? null;
  const refreshToken = event.cookies.get(REFRESH);

  // Refresh a minute before the access token runs out, so a form submitted near expiry is not lost.
  const exp = token ? tokenExpiresAt(token) : null;
  if ((!token || (exp !== null && exp - Date.now() < 60_000)) && refreshToken) {
    const auth = await refresh(event.fetch, refreshToken);
    if (auth) {
      storeSession(event.cookies, auth, secure);
      token = auth.accessToken;
    } else {
      clearSession(event.cookies);
      token = null;
    }
  }

  event.locals.token = token;
  try {
    event.locals.user = token ? JSON.parse(event.cookies.get(USER) ?? 'null') : null;
  } catch {
    event.locals.user = null;
  }

  const path = event.url.pathname;
  if (!token && !OPEN.some((p) => path === p || path.startsWith(`${p}/`))) {
    redirect(303, `/login?next=${encodeURIComponent(path + event.url.search)}`);
  }

  const response = await resolve(event, {
    transformPageChunk: ({ html }) =>
      html
        .replace('%bk.lang%', lang)
        .replace('%bk.dir%', lang === 'ar' ? 'rtl' : 'ltr')
        .replace('%bk.theme%', theme === 'dark' ? 'dark' : '')
  });
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('referrer-policy', 'same-origin');
  response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  response.headers.set('cache-control', 'no-store');
  if (secure) response.headers.set('strict-transport-security', 'max-age=31536000');
  return response;
};
