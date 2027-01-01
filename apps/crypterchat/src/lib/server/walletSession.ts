import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { secureCookies } from './authenticSession';

export const WALLET_SESSION_COOKIE = 'crypterchat_wallet_session';
const SESSION_DAYS = 30;
const DEV_FALLBACK_SECRET = 'crypterchat-local-dev-wallet-session-secret-v1';

export interface WalletSessionPayload {
  provider: 'wallet';
  address: string;
  connector: 'walletconnect' | 'injected';
  chainId?: number;
  expiresAt: string;
}

function walletKey(): Buffer {
  const secret = (env.SESSION_SECRET || process.env.SESSION_SECRET || '').trim();
  const material = secret.length >= 32 ? secret : DEV_FALLBACK_SECRET;
  return createHash('sha256').update(`wallet:${material}`).digest();
}

function seal(data: WalletSessionPayload): string {
  const k = walletKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

function unseal(value: string): WalletSessionPayload | null {
  try {
    const raw = Buffer.from(value, 'base64url');
    if (raw.length <= 28) return null;
    const decipher = createDecipheriv('aes-256-gcm', walletKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const json = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    const data = JSON.parse(json) as Partial<WalletSessionPayload>;
    if (data?.provider !== 'wallet' || !data.address || !data.expiresAt) return null;
    return data as WalletSessionPayload;
  } catch {
    return null;
  }
}

export function isValidEthAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address.trim());
}

export function toWalletSessionUser(payload: WalletSessionPayload): App.SessionUser {
  const addr = payload.address.trim();
  const lower = addr.toLowerCase();
  const shortAddr = `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  return {
    id: `wallet:${lower}`,
    email: `${lower.slice(0, 10)}@wallet.crypto`,
    username: lower,
    displayName: shortAddr,
    walletAddress: addr,
    authProvider: payload.connector
  };
}

export function startWalletSession(
  cookies: Cookies,
  input: { address: string; connector: 'walletconnect' | 'injected'; chainId?: number }
): App.SessionUser {
  const now = Date.now();
  const expiresAt = new Date(now + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const payload: WalletSessionPayload = {
    provider: 'wallet',
    address: input.address.trim(),
    connector: input.connector,
    chainId: input.chainId,
    expiresAt
  };
  const maxAge = Math.max(0, Math.floor((Date.parse(expiresAt) - now) / 1000));
  cookies.set(WALLET_SESSION_COOKIE, seal(payload), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookies(),
    maxAge
  });
  return toWalletSessionUser(payload);
}

export function endWalletSession(cookies: Cookies): void {
  cookies.delete(WALLET_SESSION_COOKIE, { path: '/', secure: secureCookies() });
}

export function getWalletSessionUser(cookies: Cookies): App.SessionUser | null {
  const raw = cookies.get(WALLET_SESSION_COOKIE);
  if (!raw) return null;
  const data = unseal(raw);
  if (!data || Date.parse(data.expiresAt) <= Date.now() || !isValidEthAddress(data.address)) {
    endWalletSession(cookies);
    return null;
  }
  return toWalletSessionUser(data);
}
