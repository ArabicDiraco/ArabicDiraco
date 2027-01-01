import { siteUrl } from './authenticSession';

const plain = (address: string) => address.trim().replace(/\/+$/, '');

/**
 * Another website that may use /api/v1 from a visitor's browser: our own address, and the ones in CORS_ALLOWED_ORIGINS on the server. A star
 * is no address, so it opens nothing.
 */
export function mayUseApi(origin: string | null): origin is string {
  if (!origin || !/^https?:\/\/[^/*]+$/.test(origin)) return false;
  return [siteUrl(), ...(process.env.CORS_ALLOWED_ORIGINS ?? '').split(',')].map(plain).includes(plain(origin));
}
