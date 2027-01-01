import { json, type RequestHandler } from '@sveltejs/kit';
import type { Channel } from '@authic/login-server';
import {
  AUTHENTIC_PENDING_COOKIE,
  AuthenticError,
  authenticAppReturnUrl,
  authenticClient,
  authenticReturnUrl,
  checkAuthenticRateLimit,
  createPendingLogin,
  deletePendingLogin,
  isAuthenticConfigured,
  safeRedirectPath,
  setPendingCookie
} from '$lib/server/authenticAuth';
import { renderLoginDotCodeSvg } from '$lib/server/dotCodeSvg';
import { visitor } from '$lib/server/limit';

const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff'
};

export const POST: RequestHandler = async (event) => {
  const { request, cookies, url, getClientAddress } = event;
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
  // An address inside our own network is the proxy's, and counting that would let one person keep everybody out.
  const { ip: counted, local } = visitor(event);
  if (!checkAuthenticRateLimit({ ip: local ? undefined : counted, sessionKey: prevNonce })) {
    return json({ error: 'rate_limited' }, { status: 429, headers: HEADERS });
  }

  const rawBody = await request.text();
  if (rawBody.length > 1024) {
    return json({ error: 'payload_too_large' }, { status: 413, headers: HEADERS });
  }

  let parsed: { channel?: unknown; returnTo?: unknown; client?: unknown } = {};
  if (rawBody.trim()) {
    try {
      parsed = JSON.parse(rawBody) as typeof parsed;
    } catch {
      return json({ error: 'invalid_json' }, { status: 400, headers: HEADERS });
    }
  }

  const channel: Channel = parsed.channel === 'app' ? 'app' : 'qr';
  const rawReturnTo =
    typeof parsed.returnTo === 'string'
      ? parsed.returnTo
      : url.searchParams.get('returnTo') ?? url.searchParams.get('next');
  const returnTo = safeRedirectPath(rawReturnTo, '/');
  const userAgent = (request.headers.get('user-agent') || '').slice(0, 200);

  try {
    const created = await authenticClient().createLoginRequest({
      channel,
      returnUrl: channel === 'app' ? (parsed.client === 'ios' ? authenticAppReturnUrl() : authenticReturnUrl()) : undefined,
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
    console.error('[telebey authentic/start] failed:', code);
    return json({ error: 'authentic_unavailable' }, { status: 503, headers: HEADERS });
  }
};
