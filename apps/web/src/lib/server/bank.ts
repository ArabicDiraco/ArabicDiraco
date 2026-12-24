import { env } from '$env/dynamic/private';
import type { UserProfile } from '@arabicdiraco/sdk';

/**
 * The Diraco Pay bank, to look at. This server asks the Diraco Pay backend (repository ArabicDiraco/DiracoPay) for a
 * short-lived token that can only read, with the service key; neither ever goes to a browser or an app. Money, cards and
 * links are changed in the Diro app only, and the backend refuses anything but GET for this token.
 * Amounts are decimal text and are never turned into floats.
 */

const TIMEOUT_MS = 8000;
const tokens = new Map<string, { token: string; until: number }>();

/** `status` is what our own callers answer: 403 when the bank refuses the person, 404, or 503. */
export class BankError extends Error {
  constructor(public readonly status: 403 | 404 | 503) {
    super('Bank unavailable');
  }
}

const read = (name: string) => (env[name] || process.env[name] || '').trim();
const apiUrl = () => read('DIRACO_PAY_API_URL').replace(/\/+$/, '');
export const bankConfigured = () => Boolean(apiUrl() && read('DIRACO_PAY_API_KEY'));

/** Where people pay a payment link: the Diro checkout. Empty until it is set, because a guess could send money to a stranger. */
export const diroUrl = () => read('DIRO_URL').replace(/\/+$/, '');

/**
 * The person's id at Diraco Pay. A DIRACO login has the same id everywhere. An AUTHENTIC login has another id for every
 * client, so it leads to the same bank account only when this site and the Pay site use the same AUTHENTIC client id.
 */
const bankId = (user: UserProfile) => user.id.replace(/^authentic:/, '');

async function ask(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${apiUrl()}/api/v1${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new BankError(503);
  }
}

async function token(user: UserProfile, fresh: boolean): Promise<string> {
  const id = bankId(user);
  const kept = tokens.get(id);
  if (!fresh && kept && kept.until - Date.now() > 60_000) return kept.token;
  const res = await ask('/diraco-pay/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Diraco-Pay-Key': read('DIRACO_PAY_API_KEY') },
    body: JSON.stringify({ centralUserId: id, email: user.email, name: user.displayName, access: 'read' })
  });
  if (!res.ok) throw new BankError(res.status === 403 ? 403 : 503);
  const body = (await res.json()) as { accessToken: string; expiresAtUtc: string };
  if (tokens.size >= 5000) tokens.delete(tokens.keys().next().value as string);
  tokens.set(id, { token: body.accessToken, until: Date.parse(body.expiresAtUtc) || Date.now() + 5 * 60_000 });
  return body.accessToken;
}

async function get<T>(user: UserProfile, path: string, retried = false): Promise<T> {
  if (!bankConfigured()) throw new BankError(503);
  const res = await ask(`/banking${path}`, { headers: { accept: 'application/json', authorization: `Bearer ${await token(user, retried)}` } });
  if (res.status === 401 && !retried) return get<T>(user, path, true);
  if (!res.ok) throw new BankError(res.status === 403 || res.status === 404 ? res.status : 503);
  return (await res.json()) as T;
}

export interface BankMembership { reference: string; type: string; displayName: string; status: string; role: string }
export interface BankAccount { id: string; number: string; name: string; currency: string; kind: string; status: string; balance: { available: string; held: string } }
export interface BankActivity { postingId: string; kind: string; description: string; amount: string; currency: string; accountId: string; postedAtUtc: string }
export interface BankOverview { accounts: BankAccount[]; recent: BankActivity[]; pendingApprovals: number; sandbox: { mode: string; simulated: boolean } }
export interface BankCard { id: string; holderName: string; form: string; brand: string; last4: string; expiry: string; status: string; dailyLimit: string | null; monthlyLimit: string | null; onlinePayments: boolean; contactless: boolean; currency: string }
export interface BankPaymentLink { id: string; code: string; title: string; amount: string | null; currency: string; reusable: boolean; status: string; paymentCount: number; paid: string }
export interface BankReceive { accountNumber: string; addresses: { network: string; address: string }[] }

const enc = encodeURIComponent;
const customer = (ref: string) => `/customers/${enc(ref)}`;

export const bank = {
  memberships: (u: UserProfile) => get<BankMembership[]>(u, '/customers'),
  overview: (u: UserProfile, ref: string) => get<BankOverview>(u, `${customer(ref)}/overview`),
  cards: (u: UserProfile, ref: string) => get<BankCard[]>(u, `${customer(ref)}/cards`),
  paymentLinks: (u: UserProfile, ref: string) => get<BankPaymentLink[]>(u, `${customer(ref)}/payment-links`),
  receive: (u: UserProfile, ref: string, account: string) => get<BankReceive>(u, `${customer(ref)}/accounts/${enc(account)}/receive`),
  activity: (u: UserProfile, ref: string, account: string, page: number) =>
    get<{ items: BankActivity[]; total: number; page: number; pageSize: number }>(u, `${customer(ref)}/activity?accountId=${enc(account)}&page=${page}&pageSize=30`)
};

/** The one the person chose, else their personal one, else the first. */
export function chooseCustomer(list: BankMembership[], chosen: string | null): BankMembership | null {
  const open = list.filter((m) => m.status !== 'closed');
  return open.find((m) => m.reference === chosen) ?? open.find((m) => m.type === 'personal') ?? open[0] ?? null;
}

/** "-1250.50" and AED: "−1,250.50 AED". Crypto keeps its decimals, without the zeros at the end. */
export function moneyText(value: string, currency: string): string {
  const [whole, decimals = ''] = value.replace('-', '').split('.');
  const frac = ['USDC', 'BTC', 'ETH'].includes(currency) ? decimals.replace(/0+$/, '').padEnd(2, '0') : decimals;
  return `${value.startsWith('-') ? '−' : ''}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${frac ? `.${frac}` : ''} ${currency}`;
}
