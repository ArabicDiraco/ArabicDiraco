import { json, type RequestHandler } from '@sveltejs/kit';
import type { Channel } from '@authic/login-server';
import {
  AUTHENTIC_PENDING_COOKIE,
  AuthenticError,
  authenticClient,
  authenticReturnUrl,
  checkAuthenticRateLimit,
  createPendingLogin,
  deletePendingLogin,
  isAuthenticConfigured,
  setPendingCookie
} from '$lib/server/authenticAuth';
import { safeRedirectPath } from '$lib/server/authFlow';
import { renderLoginDotCodeSvg } from '$lib/server/dotCodeSvg';

const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff'
};

/**
 * Starts a "Log in with AUTHENTIC" request via @authic/login-server.
 * Keeps the client secret and login request id strictly on the server, bound to this browser
 * through an HttpOnly cookie. Returns only { id, qrSvg, dotCodeSvg, displayCode, appLink, expiresAt }.
 */
export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
  if (!isAuthenticConfigured()) {
    return json({ error: 'authentic_not_configured' }, { status: 503, headers: HEADERS });
  }

  let ip = 'unknown';
  try {
    ip = getClientAddress();
  } catch {
    ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  }

  const prevNonce = cookies.get(AUTHENTIC_PENDING_COOKIE);
  if (!checkAuthenticRateLimit({ ip, sessionKey: prevNonce })) {
    return json({ error: 'rate_limited' }, { status: 429, headers: HEADERS });
  }

  const rawBody = await request.text();
  if (rawBody.length > 1024) {
    return json({ error: 'payload_too_large' }, { status: 413, headers: HEADERS });
  }

  let parsed: { channel?: unknown; returnTo?: unknown } = {};
  if (rawBody.trim()) {
    try {
      parsed = JSON.parse(rawBody) as { channel?: unknown; returnTo?: unknown };
    } catch {
      return json({ error: 'invalid_json' }, { status: 400, headers: HEADERS });
    }
  }

  const channel: Channel = parsed.channel === 'app' ? 'app' : 'qr';
  const rawReturnTo =
    typeof parsed.returnTo === 'string'
      ? parsed.returnTo
      : url.searchParams.get('returnTo') ?? url.searchParams.get('redirectTo');
  const returnTo = safeRedirectPath(rawReturnTo, '/');
  const userAgent = (request.headers.get('user-agent') || '').slice(0, 200);

  try {
    const created = await authenticClient().createLoginRequest({
      channel,
      returnUrl: channel === 'app' ? authenticReturnUrl() : undefined,
      requester: { ip, userAgent }
    });

    if (prevNonce) deletePendingLogin(prevNonce);
    const nonce = createPendingLogin({
      id: created.id,
      channel,
      returnTo,
      expiresAt: created.expiresAt,
      code: created.code
    });
    setPendingCookie(cookies, nonce);

    // Encode the login link into an AUTHENTIC Dot Code v3 SVG on the server.
    // Never return `link`, raw `token`, or any secret to the browser.
    const dotCodeSvg = renderLoginDotCodeSvg(created.link);
    return json(
      {
        id: created.id,
        qrSvg: dotCodeSvg ?? created.qrSvg,
        dotCodeSvg,
        displayCode: created.displayCode,
        appLink: created.appLink,
        expiresAt: created.expiresAt
      },
      { status: 200, headers: HEADERS }
    );
  } catch (err) {
    const code = err instanceof AuthenticError ? err.code || `http_${err.status}` : 'upstream_error';
    console.error('[authentic/start] failed:', code);
    return json({ error: 'authentic_unavailable' }, { status: 502, headers: HEADERS });
  }
};
