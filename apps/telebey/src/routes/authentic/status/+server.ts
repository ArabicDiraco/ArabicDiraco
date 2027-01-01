import { json, type RequestHandler } from '@sveltejs/kit';
import {
  AUTHENTIC_PENDING_COOKIE,
  AuthenticError,
  authenticClient,
  clearPendingCookie,
  consumePendingLogin,
  deletePendingLogin,
  getPendingLogin,
  isAuthenticConfigured,
  verifyLoginApproval
} from '$lib/server/authenticAuth';
import { startSession } from '$lib/server/sessions';

const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff'
};

export const GET: RequestHandler = async (event) => {
  const { cookies } = event;
  if (!isAuthenticConfigured()) {
    return json({ status: 'expired', error: 'authentic_not_configured' }, { status: 503, headers: HEADERS });
  }

  const nonce = cookies.get(AUTHENTIC_PENDING_COOKIE);
  const pending = getPendingLogin(nonce);
  if (!pending) {
    if (nonce) clearPendingCookie(cookies);
    return json({ status: 'expired' }, { status: 404, headers: HEADERS });
  }

  try {
    const client = authenticClient();
    const state = await client.getLoginRequest(pending.id);

    if (state.status === 'pending' || state.status === 'claimed') {
      return json({ status: state.status }, { status: 200, headers: HEADERS });
    }

    if (state.status !== 'approved') {
      deletePendingLogin(nonce);
      clearPendingCookie(cookies);
      return json({ status: state.status }, { status: 200, headers: HEADERS });
    }

    const verified = verifyLoginApproval(client, state, pending);

    const consumed = consumePendingLogin(nonce);
    clearPendingCookie(cookies);
    if (!consumed) {
      return json({ status: 'expired' }, { status: 404, headers: HEADERS });
    }

    await startSession(event, verified, event.locals.market.country);
    console.info(`[telebey authentic/status] login approved channel=${verified.channel}`);

    return json(
      {
        status: 'approved',
        channel: verified.channel,
        redirect: consumed.returnTo
      },
      { status: 200, headers: HEADERS }
    );
  } catch (err) {
    if (err instanceof AuthenticError && err.status === 400) {
      deletePendingLogin(nonce);
      clearPendingCookie(cookies);
      console.warn('[telebey authentic/status] approval verification failed:', err.code || 'bad_approval');
      return json({ status: 'rejected', error: err.code || 'verification_failed' }, { status: 400, headers: HEADERS });
    }
    const code = err instanceof AuthenticError ? err.code || `http_${err.status}` : 'upstream_error';
    console.error('[telebey authentic/status] upstream error:', code);
    return json({ error: 'authentic_unavailable' }, { status: 503, headers: HEADERS });
  }
};
