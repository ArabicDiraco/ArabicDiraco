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
import { startAuthenticSession } from '$lib/server/authenticSession';

const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff'
};

/**
 * Polls the pending AUTHENTIC login bound to this browser's HttpOnly cookie.
 * Never accepts a request id from the client. Issues the website session only after
 * `verifyApproval()` validates the Secure Enclave ECDSA P-256 signature, client id, and request id.
 */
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

    // Cryptographically verify approval (id, clientId, decision=approve, transaction=none, code, P-256 signature).
    const verified = verifyLoginApproval(client, state, pending);

    // Consume pending request once so it cannot be replayed, then issue encrypted session cookie.
    const consumed = consumePendingLogin(nonce);
    clearPendingCookie(cookies);
    if (!consumed) {
      return json({ status: 'expired' }, { status: 404, headers: HEADERS });
    }

    startAuthenticSession(cookies, verified);
    console.info(`[authentic/status] login approved method=authentic channel=${verified.channel}`);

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
      console.warn('[authentic/status] approval verification failed:', err.code || 'bad_approval');
      return json({ status: 'rejected', error: err.code || 'verification_failed' }, { status: 400, headers: HEADERS });
    }
    const code = err instanceof AuthenticError ? err.code || `http_${err.status}` : 'upstream_error';
    console.error('[authentic/status] upstream error:', code);
    return json({ error: 'authentic_unavailable' }, { status: 502, headers: HEADERS });
  }
};
