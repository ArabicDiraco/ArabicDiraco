import { createHash } from 'node:crypto';
import { error } from '@sveltejs/kit';
import type { UserProfile } from '@arabicdiraco/sdk';
import { statesMatch } from './authFlow';
import { loginWasDeleted } from './deleteAccount';
import { seal, sealingConfigured, unseal } from './sealed';
import { ensureProfile, withSiteProfile } from './siteProfile';
import { isTursoConfigured } from './turso';

/**
 * Login of the iPhone app. The app opens /app-login in the system's login window; the person logs in as on the website
 * and agrees; the site sends a code to the app's own address; the app trades the code for a token. The code only works
 * together with a secret that never left the app (PKCE), so another app that catches it can't use it.
 * The token opens nothing but /api/app and ends after 30 days.
 */

export const APP_CALLBACK = 'arabicdiraco://login';
const CODE_MS = 2 * 60_000;
const TOKEN_MS = 30 * 86_400_000;

/** A SHA-256 in base64url. */
export const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
export const STATE = /^[A-Za-z0-9_-]{16,100}$/;

type Person = Pick<UserProfile, 'id' | 'email' | 'username' | 'displayName' | 'role' | 'avatarUrl'>;

const person = (u: UserProfile): Person => ({
  id: u.id,
  email: u.email,
  username: u.username,
  displayName: u.displayName,
  role: 'User' as UserProfile['role'],
  avatarUrl: u.avatarUrl
});

export const appLoginAvailable = sealingConfigured;

export function createAppCode(user: UserProfile, challenge: string, now = Date.now()): string {
  return seal({ use: 'app-code', user: person(user), challenge, until: now + CODE_MS });
}

function open(value: unknown, use: string, now: number): Record<string, unknown> | null {
  if (typeof value !== 'string' || value.length > 4000) return null;
  const data = unseal(value);
  return data?.use === use && Number(data.until) > now ? data : null;
}

/** The token for a code, or null when the code is old, not ours, or asked for by another app. */
export function redeemAppCode(code: unknown, verifier: unknown, now = Date.now()): { token: string; user: UserProfile } | null {
  const data = open(code, 'app-code', now);
  if (!data || typeof verifier !== 'string') return null;
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  if (!statesMatch(String(data.challenge), challenge)) return null;
  return { token: seal({ use: 'app-token', user: data.user, until: now + TOKEN_MS }), user: data.user as UserProfile };
}

const openToken = (header: string | null, now = Date.now()) => open(header?.match(/^Bearer (.+)$/)?.[1], 'app-token', now);

export function readAppToken(header: string | null, now = Date.now()): UserProfile | null {
  const data = openToken(header, now);
  return data ? (data.user as UserProfile) : null;
}

/** The person using the app, with their current name on the site; 401 when they are not logged in. */
export async function requireAppUser(request: Request): Promise<UserProfile> {
  const data = openToken(request.headers.get('authorization'));
  const user = data?.user as UserProfile | undefined;
  if (!data || !user || (await loginWasDeleted(user.id, Number(data.until) - TOKEN_MS))) throw error(401, 'Log in first.');
  return isTursoConfigured() ? withSiteProfile(user, await ensureProfile(user).catch(() => null)) : user;
}

/** What the app shows of the person. */
export function appUser(u: UserProfile) {
  return {
    id: u.id,
    name: u.displayName,
    username: u.username,
    email: u.email.endsWith('@authentic.local') ? null : u.email,
    image: u.avatarUrl || null
  };
}

export const privateHeaders = { 'cache-control': 'no-store' };
