import { randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import type { VerifiedLogin } from '@authic/login-server';
import type { UserProfile } from '@arabicdiraco/sdk';
import { secureCookies } from './centralAuth';
import { loginWasDeleted } from './deleteAccount';
import { seal, sealingConfigured, unseal } from './sealed';

/**
 * Encrypted HttpOnly session cookie for "Log in with AUTHENTIC" (verified ECDSA P-256
 * Secure Enclave approval). Works standalone without requiring Turso or passwords.
 */

export const AUTHENTIC_SESSION_COOKIE = 'diraco_authentic_session';
const SESSION_DAYS = 30;

interface AuthenticSessionData {
  provider: 'authentic';
  sessionId: string;
  authentic: VerifiedLogin;
  expiresAt: string;
}

export function isAuthenticSessionConfigured(): boolean {
  return sealingConfigured();
}

function readSession(value: string): AuthenticSessionData | null {
  const data = unseal(value) as Partial<AuthenticSessionData> | null;
  if (data?.provider !== 'authentic' || !data.authentic?.subject || !data.expiresAt) return null;
  return data as AuthenticSessionData;
}

export function toAuthenticUserProfile(verified: VerifiedLogin): UserProfile {
  const email = (verified.email || '').trim().toLowerCase();
  const handleBase = (email ? email.split('@')[0] : verified.subject)
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 30);
  const username = handleBase || `user_${verified.subject.slice(0, 8)}`;
  const displayName = email
    ? email.split('@')[0]
    : verified.deviceName
      ? `AUTHENTIC (${verified.deviceName})`
      : 'AUTHENTIC Member';

  return {
    id: `authentic:${verified.subject}`,
    email: email || `${username}@authentic.local`,
    username,
    displayName,
    role: 'User',
    avatarUrl: undefined,
    isEmailVerified: Boolean(email),
    createdAtUtc: verified.approvedAt || new Date().toISOString(),
    followerCount: 0,
    followingCount: 0,
    isCreator: false
  };
}

export function startAuthenticSession(cookies: Cookies, verified: VerifiedLogin): void {
  const now = Date.now();
  const expiresAt = new Date(now + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const data: AuthenticSessionData = {
    provider: 'authentic',
    sessionId: randomBytes(24).toString('base64url'),
    authentic: {
      subject: verified.subject,
      email: verified.email ?? null,
      channel: verified.channel,
      deviceName: verified.deviceName,
      approvedAt: verified.approvedAt
    },
    expiresAt
  };
  const maxAge = Math.max(0, Math.floor((Date.parse(expiresAt) - now) / 1000));
  cookies.set(AUTHENTIC_SESSION_COOKIE, seal(data), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookies(),
    maxAge
  });
}

export function endAuthenticSession(cookies: Cookies): void {
  cookies.delete(AUTHENTIC_SESSION_COOKIE, { path: '/', secure: secureCookies() });
}

export async function getAuthenticSessionUser(cookies: Cookies): Promise<UserProfile | null> {
  const raw = cookies.get(AUTHENTIC_SESSION_COOKIE);
  if (!raw) return null;
  const data = readSession(raw);
  if (!data || Date.parse(data.expiresAt) <= Date.now()) {
    endAuthenticSession(cookies);
    return null;
  }
  const user = toAuthenticUserProfile(data.authentic);
  if (await loginWasDeleted(user.id, Date.parse(data.expiresAt) - SESSION_DAYS * 86_400_000)) {
    endAuthenticSession(cookies);
    return null;
  }
  return user;
}
