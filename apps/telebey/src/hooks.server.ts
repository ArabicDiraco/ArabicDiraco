import { randomBytes } from 'node:crypto';
import { json, redirect, type Handle, type HandleServerError, type RequestEvent, type ServerInit } from '@sveltejs/kit';
import { checkGeoAccess } from '@arabicdiraco/geo-guard';
import { hasLanguage, langOf, localise, stripLang, type Lang } from '$lib/i18n/paths';
import { siteUrl } from '$lib/server/authenticSession';
import { startSync } from '$lib/server/sync';
import { acting } from '$lib/server/acting';
import { adminVerdict, needsAdmin } from '$lib/server/adminAccess';
import { openDoor } from '$lib/server/adminDoor';
import { closedMessage, closedPage } from '$lib/server/closedPage';
import { startBackups } from '$lib/server/backup';
import { mayUseApi } from '$lib/server/cors';
import { openDb } from '$lib/server/db';
import { startCare } from '$lib/server/care';
import { startCloudCare } from '$lib/server/cloudCare';
import { guard, startFirewall } from '$lib/server/firewall';
import { noteSource } from '$lib/server/goLive';
import { dbFile } from '$lib/server/places';
import { seenIn, signedIn } from '$lib/server/sessions';
import { checkBody } from '$lib/server/shapes';
import { notifyWebsiteError } from '$lib/server/slack/client';
import { startSlackSocketMode } from '$lib/server/slack/socketMode';
import { wentWrong } from '$lib/server/sorry';
import { recordHttpRequest } from '$lib/server/telemetry';
import { startWatch } from '$lib/server/watch';

const LANG_COOKIE = 'telebey_lang';

export const init: ServerInit = async () => {
  // Without its data the site doesn't start. Better that than a site that looks open and loses orders.
  if (dbFile()) await openDb();
  // Before anything else can turn up.
  startWatch();
  startSync();
  startCloudCare();
  startCare();
  startBackups();
  startSlackSocketMode();
  await startFirewall().catch((err) => console.error('[firewall]', err));
  await openDoor().catch((err) => console.error('[admin]', err));
};

const SAFE_REQ_ID = /^[A-Za-z0-9._-]{8,64}$/;

export const handle: Handle = async (input) => {
  const { event } = input;
  const started = performance.now();
  const incomingReqId = event.request.headers.get('x-request-id')?.trim() ?? '';
  const requestId = SAFE_REQ_ID.test(incomingReqId) ? incomingReqId : `req_${randomBytes(8).toString('hex')}`;
  event.locals.requestId = requestId;
  // Who it is comes first, because the firewall tells members apart from strangers at the same address.
  event.locals.admin = null;
  event.locals.staff = null;
  event.locals.user = await signedIn(event).catch((err) => {
    console.error('[sessions]', err);
    return null;
  });
  const response = guard(event) ?? (await acting.run({ admin: null, address: '' }, async () => answer(input)));
  const { headers } = response;
  // A page says who is signed in and what that country may order. So nobody in between keeps it, and the browser asks again every time.
  if (!headers.has('cache-control')) headers.set('cache-control', 'private, no-cache');
  // Only the websites on our own list may read /api/v1 from a browser, never everybody.
  if (event.url.pathname.startsWith('/api/v1/')) {
    headers.append('vary', 'Origin');
    const origin = event.request.headers.get('origin');
    if (mayUseApi(origin)) {
      headers.set('access-control-allow-origin', origin);
      headers.set('access-control-allow-credentials', 'true');
    }
  }
  // A picture that is kept for a year must not bring back a cookie from a year ago.
  if (headers.has('set-cookie') && /max-age=[1-9]|immutable/.test(headers.get('cache-control') ?? '')) headers.set('cache-control', 'private, no-store');
  const elapsedMs = performance.now() - started;
  recordHttpRequest(event.request.method, event.route.id ?? '', response.status, elapsedMs);
  headers.set('x-request-id', requestId);
  headers.set('server-timing', `app;dur=${elapsedMs.toFixed(1)}`);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-frame-options', 'SAMEORIGIN');
  if (!headers.has('x-robots-tag')) headers.set('x-robots-tag', 'noai, noimageai');
  if (!headers.has('referrer-policy')) headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('permissions-policy', NOT_USED);
  headers.set('cross-origin-opener-policy', 'same-origin-allow-popups');
  // Admin shows pictures from /media/ on its own address. Nothing else of ours belongs in another website.
  if (event.url.pathname.startsWith('/api/')) headers.set('cross-origin-resource-policy', 'same-origin');
  if (siteUrl().startsWith('https://')) headers.set('strict-transport-security', 'max-age=31536000');
  return response;
};

/** What the site never asks a phone or computer for. Then nothing on a page can ask for it either. */
const NOT_USED = ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'serial', 'hid', 'bluetooth', 'midi', 'magnetometer', 'gyroscope', 'accelerometer', 'display-capture']
  .map((name) => `${name}=()`)
  .join(', ');

/** Where a visitor is, as far as they can't make it up themselves. Behind Cloudflare only its own headers count. */
function geoHeaders(event: RequestEvent, isAdmin: boolean): Headers {
  const headers = new Headers(event.request.headers);
  // Country rules don't go for Admin. Anybody can send a key, so it only counts once it is checked.
  if (!isAdmin) headers.delete('authorization');
  if (process.env.ADDRESS_HEADER?.toLowerCase() === 'cf-connecting-ip') {
    for (const name of ['x-vercel-ip-country', 'cloudfront-viewer-country', 'fly-client-country', 'x-country-code', 'x-geo-country', 'x-forwarded-for', 'x-real-ip']) headers.delete(name);
  }
  return headers;
}

const answer: Handle = async ({ event, resolve }) => {
  // Language: from the address, else what was last used, else what the browser asks for.
  const { pathname, search } = event.url;
  const fromPath = langOf(pathname);
  const saved = event.cookies.get(LANG_COOKIE);
  const lang: Lang =
    fromPath ?? (saved === 'ar' || saved === 'en' ? saved : /^\s*ar\b/i.test(event.request.headers.get('accept-language') ?? '') ? 'ar' : 'en');
  event.locals.lang = lang;
  const reads = event.request.method === 'GET' || event.request.method === 'HEAD';

  const api = pathname.startsWith('/api/');
  if (api && !event.route.id) return json({ error: 'Not found.' }, { status: 404, headers: { 'cache-control': 'no-store' } });
  const forAdmin = needsAdmin(event.route.id, event.request.method, event.url.searchParams);
  const authorization = event.request.headers.get('authorization');
  // Some addresses are for members, Cloud (`tbc_`), Partner (`tbp_`), Developer OAuth (`tb_tok_`), and Admin. Prometheus scrapes /api/v1/metrics with METRICS_SCRAPE_TOKEN.
  const isMetricsScrape = pathname === '/api/v1/metrics' && !event.request.headers.get('x-telebey-pass');
  const no =
    forAdmin || (api && !isMetricsScrape && authorization && !/^Bearer\s+(?:tbc_|tbp_|tb_tok_)/i.test(authorization))
      ? await adminVerdict(event, authorization)
      : null;
  // On an address that is for everybody, a wrong key makes somebody a visitor. An administrator who isn't all the way in hears so.
  if (no && (forAdmin || no.code)) return json({ error: no.error, code: no.code }, { status: no.status, headers: { 'cache-control': 'no-store' } });

  // Country rules are written for plain paths, so /ar/login has to look like /login to them.
  const plainUrl = new URL(event.url);
  plainUrl.pathname = stripLang(plainUrl.pathname);
  const request = new Request(event.url, { method: event.request.method, headers: geoHeaders(event, forAdmin || event.locals.admin !== null) });
  const geo = await checkGeoAccess({ request, url: plainUrl, getClientAddress: event.getClientAddress }, {
    siteName: 'Telebey',
    extraBypassPaths: [
      '/api/payments/stripe',
      '/api/supplier/webhook',
      '/api/slack/commands',
      '/api/slack/interactions',
      '/api/slack/events',
      '/api/v1/health',
      '/api/v1/metrics',
      '/api/v1/openapi.json',
      '/api/v1/providers/webhooks'
    ] // called by their servers, checked by signature or token
  });
  noteSource(geo.source);
  event.locals.market = { country: geo.country, open: geo.policy === 'allow' };
  if (geo.blockedResponse) {
    const { status, headers } = geo.blockedResponse;
    const wholeSite = geo.policy === 'block-site';
    if (!wholeSite && geo.policy !== 'block-register') return geo.blockedResponse; // a redirect
    if (api || !reads) {
      headers.set('content-type', 'application/json');
      return new Response(JSON.stringify({ error: closedMessage(geo.country, lang, wholeSite), code: wholeSite ? 'GEO_BLOCKED' : 'GEO_REGISTRATION_RESTRICTED' }), { status, headers });
    }
    if (wholeSite) {
      headers.set('content-type', 'text/html; charset=utf-8');
      return new Response(closedPage(geo.country), { status, headers });
    }
    // Where ordering isn't open yet, people can leave their email instead.
    redirect(307, localise('/waitlist', lang));
  }

  const wrong = api ? await checkBody(event) : null;
  if (wrong) return wrong;

  const wantsPage = reads && !event.isDataRequest;
  if (wantsPage && /^\/(en|ar)(\/|$)/i.test(pathname) && !fromPath) redirect(308, pathname.slice(0, 3).toLowerCase() + pathname.slice(3) + search);
  if (wantsPage && !fromPath && hasLanguage(pathname)) redirect(307, localise(pathname, lang) + search);
  if (fromPath && saved !== fromPath) {
    event.cookies.set(LANG_COOKIE, fromPath, { path: '/', maxAge: 31_536_000, sameSite: 'lax', httpOnly: true });
  }

  if (event.locals.user) void seenIn(event.locals.user.session, geo.country, event).catch((err) => console.error('[sessions]', err));

  // Put on a home screen, Telebey Cloud is an app with its own name and icon.
  const isCloud = /^\/cloud(\/|$)/.test(stripLang(pathname));
  const isApp = isCloud && event.url.searchParams.has('app');
  const dress = (html: string) => {
    if (!isCloud) return html;
    const own = html.replace('/apple-touch-icon.png?v=3', '/cloud-touch-icon.png').replace('/site.webmanifest', '/cloud.webmanifest');
    return isApp ? own.replace('name="theme-color" content="#1f242e"', 'name="theme-color" content="#f2f2f7"') : own;
  };
  return resolve(event, { transformPageChunk: ({ html }) => dress(html.replace('%lang%', lang).replace('%dir%', lang === 'ar' ? 'rtl' : 'ltr')) });
};

/** An address that doesn't exist is the visitor's mistake. Everything else is ours, and the visitor only hears that it went wrong. */
export const handleError: HandleServerError = ({ error, event, status }) => {
  const message = error instanceof Error ? error.message : String(error ?? 'Unhandled server error');
  if (status >= 500) {
    wentWrong(error);
    void notifyWebsiteError({ route: event.route.id ?? 'no page of ours', method: event.request.method, status, message }).catch((err) => console.error('[slack]', err));
  }
  return { message: status >= 500 ? 'Internal Error' : message };
};
