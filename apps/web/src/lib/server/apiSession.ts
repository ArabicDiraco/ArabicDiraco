import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { ArabicDiracoApiError, ArabicDiracoClient, type CentralExchangeResponse } from '@arabicdiraco/sdk';

/**
 * The API session that belongs to a website session. After a sign-in at auth.diraco.com the website hands the one-time
 * code to the API, which redeems it itself and answers with the person and its own tokens. The tokens stay on this
 * server: they are stored sealed (AES-256-GCM) next to the website session and never sent to the browser.
 */

export interface ApiTokens {
  accessToken: string;
  refreshToken: string;
  expiresAtUtc: string;
}

/** Why a signed-in person has no API session (shown as a short explanation where it matters). */
export type ApiAccessNote =
  | 'STAFF_ACCOUNT'
  | 'EMAIL_NOT_VERIFIED'
  | 'ACCOUNT_NOT_ACTIVE'
  | 'EMAIL_LINKED_ELSEWHERE'
  | 'API_UNREACHABLE'
  | 'SIGN_IN_AGAIN'
  | 'NOT_ENABLED';

const KNOWN_NOTES: ApiAccessNote[] = [
  'STAFF_ACCOUNT',
  'EMAIL_NOT_VERIFIED',
  'ACCOUNT_NOT_ACTIVE',
  'EMAIL_LINKED_ELSEWHERE',
  'API_UNREACHABLE',
  'SIGN_IN_AGAIN',
  'NOT_ENABLED'
];

export function toNote(value: unknown): ApiAccessNote | null {
  return typeof value === 'string' && (KNOWN_NOTES as string[]).includes(value) ? (value as ApiAccessNote) : null;
}

function env(name: string): string {
  return (process.env[name] || '').trim();
}

/** The app key this website has in the API's `CentralAuth:Apps` (e.g. `web`); empty turns the API sign-in off. */
export function apiSignInApp(): string {
  const app = env('API_SIGN_IN_APP').toLowerCase();
  return /^[a-z0-9-]{1,40}$/.test(app) ? app : '';
}

export function apiBaseUrl(): string {
  return env('INTERNAL_ARABICDIRACO_API_URL') || env('PUBLIC_ARABICDIRACO_API_URL') || 'http://localhost:5000';
}

function apiClient(fetchImpl?: typeof fetch): ArabicDiracoClient {
  return new ArabicDiracoClient({
    baseUrl: apiBaseUrl(),
    customFetch: fetchImpl
  });
}

// ---------- sealing ----------

let cachedKey: Buffer | null = null;

/** 32-byte key from SITE_TOKEN_KEY (or, if unset, the website's auth client secret), never stored. */
function sealKey(): Buffer {
  if (cachedKey) return cachedKey;
  const secret = env('SITE_TOKEN_KEY') || env('AUTH_CLIENT_SECRET');
  if (secret.length < 16) throw new Error('Set SITE_TOKEN_KEY (at least 16 characters) to keep API sessions.');
  cachedKey = Buffer.from(hkdfSync('sha256', secret, 'diraco-web', 'api-session-tokens v1', 32));
  return cachedKey;
}

export function canSealTokens(): boolean {
  try {
    sealKey();
    return true;
  } catch {
    return false;
  }
}

export function sealTokens(tokens: ApiTokens): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', sealKey(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64url')}.${Buffer.concat([body, cipher.getAuthTag()]).toString('base64url')}`;
}

export function openTokens(sealed: string | null | undefined): ApiTokens | null {
  if (!sealed) return null;
  try {
    const [version, ivText, bodyText] = sealed.split('.');
    if (version !== 'v1' || !ivText || !bodyText) return null;
    const data = Buffer.from(bodyText, 'base64url');
    if (data.length < 17) return null;
    const decipher = createDecipheriv('aes-256-gcm', sealKey(), Buffer.from(ivText, 'base64url'));
    decipher.setAuthTag(data.subarray(data.length - 16));
    const text = Buffer.concat([decipher.update(data.subarray(0, data.length - 16)), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(text) as Partial<ApiTokens>;
    if (typeof parsed.accessToken !== 'string' || typeof parsed.refreshToken !== 'string' || typeof parsed.expiresAtUtc !== 'string') return null;
    return parsed as ApiTokens;
  } catch {
    return null;
  }
}

/** True while the access token is good for at least another minute. */
export function isFresh(tokens: ApiTokens, now = Date.now()): boolean {
  const expires = Date.parse(tokens.expiresAtUtc);
  return Number.isFinite(expires) && expires - now > 60_000;
}

// ---------- calls to the API ----------

export type ExchangeOutcome =
  | { kind: 'ok'; response: CentralExchangeResponse }
  | { kind: 'expired' | 'blocked' | 'unavailable' }
  /** The API could not take the code (not reachable or not set up): the website redeems it itself. */
  | { kind: 'fallback' };

export async function exchangeAtApi(app: string, code: string, codeVerifier: string, fetchImpl?: typeof fetch): Promise<ExchangeOutcome> {
  try {
    const response = await apiClient(fetchImpl).centralExchange({
      app,
      code,
      codeVerifier
    });
    return { kind: 'ok', response };
  } catch (err) {
    if (err instanceof ArabicDiracoApiError) {
      if (err.statusCode === 403) return { kind: 'blocked' };
      if (err.code === 'INVALID_CODE') return { kind: 'expired' };
      if (err.code === 'AUTH_UNAVAILABLE') return { kind: 'unavailable' };
    }
    // Network error, NOT_CONFIGURED, UNKNOWN_APP or a server error: the code never reached the auth platform.
    return { kind: 'fallback' };
  }
}

export type RefreshOutcome = { kind: 'ok'; tokens: ApiTokens } | { kind: 'rejected' } | { kind: 'unreachable' };

export async function refreshAtApi(refreshToken: string, fetchImpl?: typeof fetch): Promise<RefreshOutcome> {
  try {
    const res = (await apiClient(fetchImpl).refreshToken({
      refreshToken
    })) as unknown as Partial<ApiTokens>;
    if (typeof res.accessToken === 'string' && typeof res.refreshToken === 'string' && typeof res.expiresAtUtc === 'string') {
      return {
        kind: 'ok',
        tokens: {
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
          expiresAtUtc: res.expiresAtUtc
        }
      };
    }
    return { kind: 'unreachable' };
  } catch (err) {
    if (err instanceof ArabicDiracoApiError && err.statusCode >= 400 && err.statusCode < 500 && err.statusCode !== 429) {
      return { kind: 'rejected' };
    }
    return { kind: 'unreachable' };
  }
}

/** Best effort: ends the API session behind a website session that is ending. */
export async function revokeAtApi(refreshToken: string, fetchImpl?: typeof fetch): Promise<void> {
  await apiClient(fetchImpl)
    .revokeRefreshToken(refreshToken)
    .catch(() => {});
}

/**
 * One refresh per refresh token in this server process. Refresh tokens are single use and the API ends every session of
 * a person when a used one comes back, so requests that read the same old token share one refresh, and its result is
 * kept for half a minute for requests that read the session just before it was updated.
 */
const inFlight = new Map<string, Promise<RefreshOutcome>>();
const recent = new Map<string, { outcome: RefreshOutcome; at: number }>();
const RECENT_MS = 30_000;

function tokenKey(refreshToken: string): string {
  return createHash('sha256').update(refreshToken).digest('base64url');
}

export function refreshOnce(refreshToken: string, fetchImpl?: typeof fetch, now = Date.now()): Promise<RefreshOutcome> {
  const key = tokenKey(refreshToken);
  for (const [k, v] of recent) if (now - v.at > RECENT_MS) recent.delete(k);
  const done = recent.get(key);
  if (done) return Promise.resolve(done.outcome);
  const running = inFlight.get(key);
  if (running) return running;
  const started = refreshAtApi(refreshToken, fetchImpl)
    .then((outcome) => {
      if (outcome.kind !== 'unreachable') recent.set(key, { outcome, at: Date.now() });
      return outcome;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, started);
  return started;
}
