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
  safeRedirectPath,
  setPendingCookie
} from '$lib/server/authenticAuth';
import { renderLoginDotCodeSvg } from '$lib/server/dotCodeSvg';

const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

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

  const parsed = (await request.json().catch(() => ({}))) as { channel?: unknown; returnTo?: unknown };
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
    console.error('[crypterchat authentic/start] failed:', code);
    return json({ error: 'authentic_unavailable' }, { status: 503, headers: HEADERS });
  }
};
