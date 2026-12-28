import { HELP, helpAnchor } from './help';

/**
 * The search bar in the navbar searches three things:
 * - the pages of Diraco Pay;
 * - the Help questions and answers;
 * - the payer's own receipts on this device (by receipt number, invoice number, name or note).
 */

export interface SearchablePayment {
  id: string;
  reference: string;
  payerName: string;
  note: string;
  amount: number;
  currency: string;
  createdAtUtc: string;
}

export interface SearchResults {
  query: string;
  pages: { title: string; href: string; text: string }[];
  help: { title: string; href: string; text: string }[];
  payments: SearchablePayment[];
  total: number;
}

export const PAGES = [
  { title: 'Pay an invoice', href: '/pay', text: 'Enter your invoice number, amount and email, then review and confirm.', keywords: 'pay payment invoice amount bill checkout' },
  { title: 'My payments', href: '/payments', text: 'Your recent receipts on this device.', keywords: 'receipts history payments paid' },
  { title: 'Personal', href: '/personal', text: 'Diraco Pay for people: accounts, cards, payments, exchange and transfers abroad.', keywords: 'personal particulieren account card exchange send abroad savings app' },
  { title: 'Business', href: '/business', text: 'Get paid with payment links and QR codes, pay suppliers, and give your team cards.', keywords: 'business company zakelijk merchant payment link qr payouts team cards' },
  { title: 'Design your card', href: '/dashboard/card/design', text: 'Choose a pattern, colours, a finish and a sticker, and turn your card round in 3D.', keywords: 'card design 3d colours sticker look kaart ontwerpen' },
  { title: 'AUTHENTIC', href: '/authentic', text: 'iOS authenticator, Face ID login and payment approvals, EU Wallet and government browser.', keywords: 'authentic authenticator totp 2fa passkey face id approval identity eu wallet browser authic' },
  { title: 'AUTHENTIC: How it works', href: '/authentic/how-it-works', text: 'Passwordless email + passkey sign-in, offline TOTP codes and QR approvals.', keywords: 'authentic how it works totp otpauth passkey architecture' },
  { title: 'AUTHENTIC: Login & Approvals', href: '/authentic/approvals', text: 'Web QR and mobile app approvals signed by the Secure Enclave.', keywords: 'authentic approvals login dynamic linking psd2 qr match code' },
  { title: 'AUTHENTIC: Identity & EU Wallet', href: '/authentic/identity', text: 'On-device passport/ID MRZ scan, EU Digital Identity Wallet and Secure Browser.', keywords: 'authentic identity passport emirates id mrz eu wallet openid4vci openid4vp secure browser digid' },
  { title: 'AUTHENTIC: Security & Devices', href: '/authentic/security', text: 'Trusted Devices, ES256 sessions, rotating refresh tokens and audit log.', keywords: 'authentic security trusted devices revoke masvs psd2 audit log' },
  { title: 'Blog', href: '/blog', text: 'Guides and news about paying with Diraco Pay.', keywords: 'blog guides news articles learn basics' },
  { title: 'Help', href: '/help', text: 'Answers to common questions and how to contact DIRACO.', keywords: 'help faq questions contact support' }
];

export const MAX_QUERY = 80;

export function normalize(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

/** Every word of the query must appear somewhere in the text. */
function matches(haystack: string, words: string[]): boolean {
  const text = normalize(haystack);
  return words.every((w) => text.includes(w));
}

export function search(rawQuery: string, payments: SearchablePayment[]): SearchResults {
  const query = rawQuery.trim().slice(0, MAX_QUERY);
  const words = normalize(query).split(' ').filter(Boolean);
  if (!words.length) return { query, pages: [], help: [], payments: [], total: 0 };

  const pages = PAGES.filter((p) => matches(`${p.title} ${p.text} ${p.keywords}`, words)).map(({ title, href, text }) => ({ title, href, text }));
  const help = HELP.map((item, i) => ({ item, i }))
    .filter(({ item }) => matches(`${item.q} ${item.a}`, words))
    .map(({ item, i }) => ({ title: item.q, href: `/help#${helpAnchor(i)}`, text: item.a }));
  const found = payments.filter((p) => matches(`${p.id} ${p.reference} ${p.payerName} ${p.note}`, words));

  return { query, pages, help, payments: found, total: pages.length + help.length + found.length };
}

/** What the navbar search suggests while someone types (same shape as the main site's SmartSearch). */
export interface Suggestions {
  q: string;
  payments: { id: string; reference: string; amount: number; currency: string; href: string }[];
  help: { label: string; hint: string; href: string }[];
  pages: { label: string; hint: string; href: string }[];
}

export const EMPTY_SUGGESTIONS: Suggestions = { q: '', payments: [], help: [], pages: [] };

export function suggest(rawQuery: string, payments: SearchablePayment[]): Suggestions {
  const r = search(rawQuery, payments);
  return {
    q: r.query,
    payments: r.payments.slice(0, 5).map((p) => ({ id: p.id, reference: p.reference, amount: p.amount, currency: p.currency, href: `/payments/${p.id}` })),
    help: r.help.slice(0, 4).map((h) => ({ label: h.title, hint: h.text, href: h.href })),
    pages: r.pages.slice(0, 3).map((p) => ({ label: p.title, hint: p.text, href: p.href }))
  };
}
