import { getHeader, getRequestURL, type H3Event } from 'h3';

const setting = (name: string): string => process.env[name]?.trim() ?? '';
const bare = (address: string): string => address.replace(/\/+$/, '');

/** The Arabic Diraco API, which knows the accounts and passwords. */
export const apiBase = (): string => bare(String(useRuntimeConfig().arabicDiracoInternalApiUrl));
export const telebeyBase = (): string => bare(setting('TELEBEY_API_URL') || 'http://localhost:3006');
export const homenetBase = (): string => bare(setting('HOMENET_API_URL') || 'http://localhost:3005');
/** The private door of the chatbot for social media. Its public one doesn't answer Admin at all. */
export const chatbotBase = (): string => bare(setting('TELEBEY_SOCIAL_API_URL') || 'http://localhost:3009');
/** The same on the Telebey site. With it that site knows for sure that a question comes from here. */
export const linkSecret = (): string => setting('ADMIN_LINK_SECRET');
/** The same as ADMIN_API_TOKEN on the chatbot's server. It signs questions and never travels itself. */
export const chatbotSecret = (): string => setting('TELEBEY_SOCIAL_ADMIN_TOKEN');

/** Admin's own address, such as https://admin.telebey.com. Empty on a computer where somebody works on Admin. */
export const ownOrigin = (): string => {
  try { return new URL(setting('ADMIN_ORIGIN')).origin; } catch { return ''; }
};
export const originOf = (event: H3Event): string => ownOrigin() || getRequestURL(event, { xForwardedProto: true }).origin;

/** Who is asking. Visitors can make up every header, so only the one that ADDRESS_HEADER names counts, which the proxy in front fills in. */
export function visitorAddress(event: H3Event): string {
  const name = setting('ADDRESS_HEADER').toLowerCase();
  const list = name ? (getHeader(event, name) ?? '').split(',') : [];
  // Each proxy adds one at the end.
  const told = (name === 'x-forwarded-for' ? list.at(-1) : list[0]) ?? '';
  return (told || event.node.req.socket?.remoteAddress || '').trim().replace(/^::ffff:/i, '').slice(0, 64);
}
