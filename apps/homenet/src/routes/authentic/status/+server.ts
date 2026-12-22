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
import { startAuthenticSession, toAuthenticSessionUser } from '$lib/server/authenticSession';
import { getOwnProfile } from '$lib/server/accountStore';

const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff'
};

export const GET: RequestHandler = async ({ cookies }) => {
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

    startAuthenticSession(cookies, verified);
    await getOwnProfile(toAuthenticSessionUser(verified));
    console.info(`[homenet authentic/status] login approved channel=${verified.channel}`);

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
      console.warn('[homenet authentic/status] approval verification failed:', err.code || 'bad_approval');
      return json({ status: 'rejected', error: err.code || 'verification_failed' }, { status: 400, headers: HEADERS });
    }
    const code = err instanceof AuthenticError ? err.code || `http_${err.status}` : 'upstream_error';
    console.error('[homenet authentic/status] upstream error:', code);
    return json({ error: 'authentic_unavailable' }, { status: 502, headers: HEADERS });
  }
};
