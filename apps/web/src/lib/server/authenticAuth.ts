import { randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import {
  AuthenticError,
  AuthenticLogin,
  type Channel,
  type LoginRequestState,
  type VerifiedLogin
} from '@authic/login-server';
import { secureCookies, siteUrl } from './centralAuth';
import { isAuthenticSessionConfigured } from './authenticSession';
import { safeRedirectPath } from './authFlow';

/**
 * Server-side "Log in with AUTHENTIC" integration (@authic/login-server),
 * matching the AUTHENTIC setup used in /Users/ericksonathome/Documents/e2xs and DiracoPay.
 *
 * Security invariants:
 * - Client secret stays strictly on the server (never sent to browser or logs).
 * - Every login request id is kept server-side, bound to the browser that started it via an
 *   HttpOnly cookie holding a random nonce. A second browser knowing a request id cannot finish login.
 * - Every approval is cryptographically verified via `verifyApproval()` before a session is issued.
 * - `/authentic/start` is rate-limited per IP and per browser session.
 */

export const AUTHENTIC_PENDING_COOKIE = 'diraco_web_authentic_pending';
const PENDING_COOKIE_MAX_AGE = 180; // 3 minutes (requests live 2 minutes)
const MAX_PENDING_ENTRIES = 5000;
const RATE_WINDOW_MS = 2 * 60 * 1000;
const MAX_STARTS_PER_IP = 12;
const MAX_STARTS_PER_SESSION = 6;

export interface PendingAuthenticLogin {
  id: string;
  channel: Channel;
  returnTo: string;
  expiresAt: number;
  /** The 6-character code shown on the page; the signed approval must carry the same one. */
  code?: string;
}

const pendingStore = new Map<string, PendingAuthenticLogin>();
const ipBuckets = new Map<string, number[]>();
const sessionBuckets = new Map<string, number[]>();

function readEnv(name: string): string {
  return (env[name] || process.env[name] || '').trim();
}

export function authenticBaseUrl(): string {
  return (readEnv('AUTHENTIC_BASE') || 'https://api.authic.org').replace(/\/+$/, '');
}

/** Internal upstream URL when talking to a co-hosted authentic-api (as in e2xs). */
export function authenticUpstreamUrl(): string {
  return (readEnv('AUTHENTIC_API_INTERNAL_URL') || authenticBaseUrl()).replace(/\/+$/, '');
}

export function authenticClientId(): string {
  return readEnv('AUTHENTIC_CLIENT_ID');
}

export function authenticClientSecret(): string {
  return readEnv('AUTHENTIC_CLIENT_SECRET');
}

/** Exact mobile-web return URL registered on the AUTHENTIC API. */
export function authenticReturnUrl(): string {
  return readEnv('AUTHENTIC_RETURN_URL') || `${siteUrl()}/authentic/return`;
}

export function isAuthenticConfigured(): boolean {
  return Boolean(authenticClientId() && authenticClientSecret() && isAuthenticSessionConfigured());
}

export function authenticClient(customFetch?: typeof fetch): AuthenticLogin {
  const clientId = authenticClientId();
  const clientSecret = authenticClientSecret();
  if (!clientId || !clientSecret) {
    throw new Error('AUTHENTIC is not configured. Set AUTHENTIC_CLIENT_ID and AUTHENTIC_CLIENT_SECRET.');
  }

  const upstream = authenticUpstreamUrl();
  const internalUrl = readEnv('AUTHENTIC_API_INTERNAL_URL');
  const apiHost = (readEnv('AUTHENTIC_API_HOST') || 'api.authic.org').trim().toLowerCase();

  const effectiveFetch: typeof fetch | undefined =
    customFetch ??
    (internalUrl
      ? (input, init) => {
          const headers = new Headers(init?.headers);
          if (!headers.has('x-forwarded-host')) {
            headers.set('x-forwarded-host', apiHost);
          }
          return fetch(input, { ...init, headers });
        }
      : undefined);

  return new AuthenticLogin({
    baseUrl: upstream,
    clientId,
    clientSecret,
    fetch: effectiveFetch
  });
}

function prunePending(now = Date.now()) {
  for (const [nonce, entry] of pendingStore) {
    if (entry.expiresAt + 30_000 <= now) pendingStore.delete(nonce);
  }
  while (pendingStore.size >= MAX_PENDING_ENTRIES) {
    const oldest = pendingStore.keys().next().value;
    if (!oldest) break;
    pendingStore.delete(oldest);
  }
}

export function createPendingLogin(input: {
  id: string;
  channel: Channel;
  returnTo?: string | null;
  expiresAt: string;
  code?: string;
}): string {
  prunePending();
  const nonce = randomBytes(24).toString('base64url');
  const parsedExpiry = Date.parse(input.expiresAt);
  pendingStore.set(nonce, {
    id: input.id,
    channel: input.channel,
    returnTo: safeRedirectPath(input.returnTo, '/'),
    expiresAt: Number.isNaN(parsedExpiry) ? Date.now() + 120_000 : parsedExpiry,
    code: input.code
  });
  return nonce;
}

export function getPendingLogin(nonce: string | undefined): PendingAuthenticLogin | null {
  if (!nonce) return null;
  const entry = pendingStore.get(nonce);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt + 30_000) {
    pendingStore.delete(nonce);
    return null;
  }
  return entry;
}

export function consumePendingLogin(nonce: string | undefined): PendingAuthenticLogin | null {
  const entry = getPendingLogin(nonce);
  if (nonce) pendingStore.delete(nonce);
  return entry;
}

export function deletePendingLogin(nonce: string | undefined) {
  if (nonce) pendingStore.delete(nonce);
}

export function setPendingCookie(cookies: Cookies, nonce: string) {
  cookies.set(AUTHENTIC_PENDING_COOKIE, nonce, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookies(),
    maxAge: PENDING_COOKIE_MAX_AGE
  });
}

export function clearPendingCookie(cookies: Cookies) {
  cookies.delete(AUTHENTIC_PENDING_COOKIE, { path: '/', secure: secureCookies() });
}

function pruneBucket(map: Map<string, number[]>, key: string, now: number): number[] {
  const existing = (map.get(key) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  map.set(key, existing);
  return existing;
}

function recordBucket(map: Map<string, number[]>, key: string, list: number[], now: number) {
  list.push(now);
  map.set(key, list);
  if (map.size > MAX_PENDING_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
}

/** Sliding-window rate limit for POST /authentic/start (per IP and per browser session). */
export function checkAuthenticRateLimit(input: { ip?: string; sessionKey?: string }, now = Date.now()): boolean {
  const ipList = input.ip ? pruneBucket(ipBuckets, input.ip, now) : null;
  const sessList = input.sessionKey ? pruneBucket(sessionBuckets, input.sessionKey, now) : null;
  if (ipList && ipList.length >= MAX_STARTS_PER_IP) return false;
  if (sessList && sessList.length >= MAX_STARTS_PER_SESSION) return false;
  if (input.ip && ipList) recordBucket(ipBuckets, input.ip, ipList, now);
  if (input.sessionKey && sessList) recordBucket(sessionBuckets, input.sessionKey, sessList, now);
  return true;
}

/** The value of one line ("code=K7Q4M2") of the signed approval text. */
export function signedLine(state: LoginRequestState, name: string): string | undefined {
  const line = (state.result?.signedPayload ?? '').split('\n').find((l) => l.startsWith(`${name}=`));
  return line?.slice(name.length + 1);
}

/**
 * Verifies a login approval for a pending login: everything verifyApproval() checks (request id, client,
 * decision, no transaction, device signature) plus the code the page showed.
 */
export function verifyLoginApproval(
  client: AuthenticLogin,
  state: LoginRequestState,
  pending: PendingAuthenticLogin
): VerifiedLogin {
  const verified = client.verifyApproval(state, { id: pending.id });
  if (pending.code && signedLine(state, 'code') !== pending.code) {
    throw new AuthenticError(400, 'code_mismatch', 'Approved a different code');
  }
  return verified;
}

/** Test-only helper to clear in-memory pending requests and rate-limit buckets. */
export function resetAuthenticStoresForTests() {
  pendingStore.clear();
  ipBuckets.clear();
  sessionBuckets.clear();
}

export { AuthenticError };
