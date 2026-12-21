import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { VerifiedLogin } from '@authic/login-server';
import type { UserProfile } from '@arabicdiraco/sdk';
import { secureCookies } from './centralAuth';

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

function readSecret(): string {
  return (env.SESSION_SECRET || process.env.SESSION_SECRET || '').trim();
}

function key(): Buffer | null {
  const secret = readSecret();
  return secret.length >= 32 ? createHash('sha256').update(secret).digest() : null;
}

export function isAuthenticSessionConfigured(): boolean {
  return key() !== null;
}

function seal(data: AuthenticSessionData): string {
  const k = key();
  if (!k) throw new Error('SESSION_SECRET is not configured (at least 32 characters).');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

function unseal(value: string): AuthenticSessionData | null {
  const k = key();
  if (!k) return null;
  try {
    const raw = Buffer.from(value, 'base64url');
    if (raw.length <= 28) return null;
    const decipher = createDecipheriv('aes-256-gcm', k, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const json = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    const data = JSON.parse(json) as Partial<AuthenticSessionData>;
    if (data?.provider !== 'authentic' || !data.authentic?.subject || !data.expiresAt) return null;
    return data as AuthenticSessionData;
  } catch {
    return null;
  }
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

export function getAuthenticSessionUser(cookies: Cookies): UserProfile | null {
  const raw = cookies.get(AUTHENTIC_SESSION_COOKIE);
  if (!raw) return null;
  const data = unseal(raw);
  if (!data || Date.parse(data.expiresAt) <= Date.now()) {
    endAuthenticSession(cookies);
    return null;
  }
  return toAuthenticUserProfile(data.authentic);
}
