import { error, json, redirect, type Handle, type ServerInit } from '@sveltejs/kit';
import { checkGeoAccess } from '@arabicdiraco/geo-guard';
import { ADMIN_PROBLEMS, checkAdmin, needsAdmin } from '$lib/server/adminAccess';
import { checkAppGate } from '$lib/server/appGate';
import { getAuthenticSessionUser } from '$lib/server/authenticSession';
import { loadSettings } from '$lib/server/settingsStore';
import { watchWaiting } from '$lib/server/waitingMail';
import { DEFAULT_LANG, isLang, langFromPath, stripLang, translate, type Lang } from '$lib/i18n';

const SAFE_DOMAINS = new Set([
  'diraco.com',
  'www.diraco.com',
  'diraco.ae',
  'www.diraco.ae',
  'homenet.ae',
  'www.homenet.ae'
]);

const LANG_COOKIE = 'homenet_lang';

function isSafeOrigin(origin: string | null): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'https:' && SAFE_DOMAINS.has(parsed.hostname.toLowerCase())) return true;
    if (process.env.NODE_ENV !== 'production' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Language for a visitor who opens an address without /en or /ar: their last choice, else their browser's. */
function preferredLang(cookie: string | undefined, acceptLanguage: string | null): Lang {
  if (isLang(cookie)) return cookie;
  for (const part of (acceptLanguage || '').split(',')) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if (isLang(code)) return code;
  }
  return DEFAULT_LANG;
}

/** Pages live under /en and /ar; the API, AUTHENTIC endpoints, robots.txt, sitemap.xml, llms.txt and missing files do not. */
function isPageRequest(routeId: string | null, pathname: string): boolean {
  return (
    routeId !== null &&
    !routeId.startsWith('/api') &&
    !routeId.startsWith('/authentic') &&
    !pathname.startsWith('/authentic') &&
    !/\.[a-z0-9]+$/i.test(pathname)
  );
}

/** For every answer: no other site may show HomeNet in a frame, and browsers do not guess what a file is. */
const SAFE_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()'
};

export const init: ServerInit = () => watchWaiting();

export const handle: Handle = async (input) => {
  const response = await answer(input);
  for (const [name, value] of Object.entries(SAFE_HEADERS)) response.headers.set(name, value);
  if (input.event.url.protocol === 'https:') response.headers.set('strict-transport-security', 'max-age=31536000');
  return response;
};

const answer: Handle = async ({ event, resolve }) => {
  const geo = await checkGeoAccess(event, {
    siteName: 'HomeNet',
    extraRegisterPaths: ['/submit', '/en/submit', '/ar/submit', '/api/homenet/app/submit']
  });
  if (geo.blockedResponse) return geo.blockedResponse;

  const reqOrigin = event.request.headers.get('origin');
  const safeCors = event.url.pathname.startsWith('/api/homenet/') && isSafeOrigin(reqOrigin);

  if (safeCors && event.request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': reqOrigin!,
        'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'access-control-allow-headers': 'Content-Type, Authorization, X-HomeNet-App',
        'access-control-allow-credentials': 'true',
        vary: 'Origin'
      }
    });
  }

  if (needsAdmin(event.route.id, event.request.method, event.url.searchParams)) {
    const access = await checkAdmin(event.request.headers.get('authorization'));
    if (access !== 200) {
      return json({ error: ADMIN_PROBLEMS[access] }, { status: access, headers: { 'cache-control': 'no-store' } });
    }
    event.locals.admin = true;
  }
  await loadSettings();

  const { pathname, search } = event.url;
  const urlLang = langFromPath(pathname);
  if (!urlLang && ['GET', 'HEAD'].includes(event.request.method) && isPageRequest(event.route.id, pathname)) {
    const target = preferredLang(event.cookies.get(LANG_COOKIE), event.request.headers.get('accept-language'));
    redirect(307, `/${target}${pathname === '/' ? '' : pathname}${search}`);
  }
  const lang = urlLang ?? preferredLang(event.cookies.get(LANG_COOKIE), event.request.headers.get('accept-language'));
  event.locals.lang = lang;

  const asked = event.url.searchParams.get('lang');
  const refused = checkAppGate(event.route.id, event.request, isLang(asked) ? asked : lang);
  if (refused) return refused;

  if (urlLang && event.cookies.get(LANG_COOKIE) !== urlLang) {
    event.cookies.set(LANG_COOKIE, urlLang, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 });
  }

  const user = getAuthenticSessionUser(event.cookies);
  event.locals.user = user;
  const routeId = event.route.id;

  if (!user && routeId?.startsWith('/account')) {
    if (!['GET', 'HEAD'].includes(event.request.method)) error(401, translate(lang, 'Please sign in first.'));
    redirect(303, `/${lang}/login?next=${encodeURIComponent(stripLang(pathname) + search)}`);
  }

  const response = await resolve(event, {
    transformPageChunk: ({ html }) => html.replace('%lang%', lang).replace('%dir%', lang === 'ar' ? 'rtl' : 'ltr')
  });
  if (safeCors && reqOrigin) {
    response.headers.set('Access-Control-Allow-Origin', reqOrigin);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.append('Vary', 'Origin');
  }
  response.headers.set('X-Diraco-Country', geo.country);
  response.headers.set('X-Diraco-Geo-Policy', geo.policy);
  return response;
};
