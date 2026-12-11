import { isRedirect, redirect, type RequestHandler } from '@sveltejs/kit';
import { PryselSSOError } from '@prysel/sso';
import { centralAuth, isCentralAuthConfigured, secureCookies } from '$lib/server/centralAuth';
import { createAppSession, endAppSession, SESSION_COOKIE, sessionCookieOptions } from '$lib/server/appSession';
import { authErrorPath, decodeFlow, FLOW_COOKIE, statesMatch } from '$lib/server/authFlow';
import { apiSignInApp, exchangeAtApi, type ApiAccessNote, type ApiTokens } from '$lib/server/apiSession';
import type { PryselUser } from '@prysel/sso';

/**
 * Return address after sign-in at the central auth platform. Checks the state, exchanges the
 * one-time code (with the PKCE verifier) for the central user, and starts this site's session.
 */
export const GET: RequestHandler = async ({ url, cookies, request, locals }) => {
  const flow = decodeFlow(cookies.get(FLOW_COOKIE));
  cookies.delete(FLOW_COOKIE, { path: '/auth', secure: secureCookies() });

  const code = url.searchParams.get('code') ?? undefined;
  const state = url.searchParams.get('state') ?? undefined;
  const authError = url.searchParams.get('error');

  if (!flow || !statesMatch(flow.state, state)) {
    throw redirect(303, authErrorPath('expired'));
  }

  if (authError) {
    if (authError === 'access_denied') throw redirect(303, flow.redirectTo);
    throw redirect(303, authErrorPath('failed'));
  }

  if (!code || !isCentralAuthConfigured()) {
    throw redirect(303, authErrorPath('failed'));
  }

  let sessionToken: string;
  try {
    // When the API takes part, it redeems the code itself and also opens the person's API session.
    let user: PryselUser | null = null;
    let api: { tokens: ApiTokens | null; note: ApiAccessNote | null } = {
      tokens: null,
      note: null
    };
    const app = apiSignInApp();
    if (app) {
      const outcome = await exchangeAtApi(app, code, flow.codeVerifier);
      if (outcome.kind === 'ok') {
        user = outcome.response.central as PryselUser;
        api = {
          tokens: outcome.response.api,
          note: outcome.response.api ? null : outcome.response.apiUnavailableReason
        };
      } else if (outcome.kind === 'fallback') {
        api.note = 'API_UNREACHABLE';
      } else {
        throw redirect(303, authErrorPath(outcome.kind));
      }
    }
    if (!user) user = (await centralAuth().exchangeCode(code, flow.codeVerifier)).user;
    sessionToken = await createAppSession(user, request.headers.get('user-agent'), api);
  } catch (err) {
    if (isRedirect(err)) throw err;
    if (err instanceof PryselSSOError && err.status === 403) {
      throw redirect(303, authErrorPath('blocked'));
    }
    if (err instanceof PryselSSOError && err.status >= 400 && err.status < 500) {
      throw redirect(303, authErrorPath('expired'));
    }
    throw redirect(303, authErrorPath('unavailable'));
  }

  // A fresh sign-in while still signed in (renewing API access) replaces the old session.
  if (locals.siteSessionToken) await endAppSession(locals.siteSessionToken).catch(() => {});
  cookies.set(SESSION_COOKIE, sessionToken, sessionCookieOptions());
  throw redirect(303, flow.redirectTo);
};
