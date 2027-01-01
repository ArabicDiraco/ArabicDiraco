import { env } from '$env/dynamic/private';
import type { VerifiedLogin } from '@authic/login-server';

function readEnv(name: string): string {
  return (env[name] || process.env[name] || '').trim();
}

export function siteUrl(): string {
  const configured = (readEnv('PUBLIC_SITE_URL') || readEnv('ORIGIN')).replace(/\/+$/, '');
  return configured || 'http://localhost:3006';
}

export function secureCookies(): boolean {
  const url = siteUrl();
  if (url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1')) return false;
  return url.startsWith('https://') || process.env.NODE_ENV === 'production';
}

/** Empty until it is long enough to be a secret. */
export function sessionSecret(): string {
  const secret = readEnv('SESSION_SECRET');
  // Everybody can read the example in .env.example, and with it could sign in as anyone.
  if (process.env.NODE_ENV === 'production' && secret.startsWith('replace-with')) return '';
  return secret.length >= 32 ? secret : '';
}

export const isAuthenticSessionConfigured = (): boolean => sessionSecret() !== '';

/** AUTHENTIC gives everybody a number of their own. That, and not the email address, says whose something is. */
export function toAuthenticSessionUser(verified: VerifiedLogin): Omit<App.SessionUser, 'sure' | 'session'> {
  const email = (verified.email || '').trim().toLowerCase();
  const handleBase = (email ? email.split('@')[0] : verified.subject)
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 30);
  const username = handleBase || `user_${verified.subject.slice(0, 8)}`;
  const displayName = email
    ? email.split('@')[0]
    : verified.deviceName
      ? `AUTHENTIC (${verified.deviceName})`
      : 'Member';

  return {
    id: `authentic:${verified.subject}`,
    email: email || `${username}@authentic.local`,
    username,
    displayName
  };
}
