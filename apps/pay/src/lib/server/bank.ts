import { randomUUID } from 'node:crypto';
import { env } from '$env/dynamic/private';
import type { Cookies } from '@sveltejs/kit';
import type { PayUser } from '$lib/server/authFlow';
import { backend } from '$lib/server/store';
import type { BankAccount, BankActivity, BankCard, BankCustomer, BankMembership, BankOverview, BankReceive, BankTransfer, BankQuote, BankBeneficiary, BankPage, BankStatement,
  BankMember, BankPaymentLink, BankSales, BankLinkPayment, PublicLink, LinkReceipt } from '$lib/bank';

/**
 * Banking for the signed-in payer, through the Diraco Pay backend (`backend/`, /api/v1/banking).
 *
 * The payer signs in at auth.diraco.com. This server then asks the backend for a short-lived banking token for that
 * central account (POST /api/v1/diraco-pay/session, with the server-side DIRACO_PAY_API_KEY) and keeps it in memory on
 * the server: the token never reaches the browser. Every banking call is made from here.
 *
 * Sandbox: every balance, card and payment is simulated until a licensed partner is connected.
 */

const TIMEOUT_MS = 10000;
const tokens = new Map<string, { token: string; expiresAt: number }>();
const MAX_CACHED = 5000;

export class BankError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string | null = null,
    public fields: Record<string, string> = {}
  ) {
    super(message);
  }
}

export function bankConfigured(): boolean {
  return backend() !== null;
}

export function apiUrl(): string {
  return (env.DIRACO_PAY_API_URL || env.ARABICDIRACO_API_URL || 'http://localhost:5000').replace(/\/$/, '');
}

async function token(user: PayUser, fresh = false): Promise<string> {
  const cached = tokens.get(user.id);
  if (!fresh && cached && cached.expiresAt - Date.now() > 60_000) return cached.token;
  const api = backend();
  if (!api) throw new BankError(503, 'Banking is not connected on this server yet.');
  let res: Response;
  try {
    res = await fetch(`${api.url}/api/v1/diraco-pay/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', 'X-Diraco-Pay-Key': api.key },
      body: JSON.stringify({ centralUserId: user.id, email: user.email, name: user.displayName }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch {
    throw new BankError(503, 'Diraco Pay can’t be reached right now. Please try again in a moment.');
  }
  if (!res.ok) throw new BankError(res.status === 403 ? 403 : 503, res.status === 403 ? 'This account can’t use banking right now.' : 'Banking is unavailable right now.');
  const body = (await res.json()) as { accessToken: string; expiresAtUtc: string };
  if (tokens.size >= MAX_CACHED) tokens.delete(tokens.keys().next().value as string);
  tokens.set(user.id, { token: body.accessToken, expiresAt: Date.parse(body.expiresAtUtc) || Date.now() + 10 * 60_000 });
  return body.accessToken;
}

/** Forget the payer's banking token (on sign-out). */
export function forgetBankSession(userId: string) {
  tokens.delete(userId);
}

async function call<T>(user: PayUser, path: string, init: RequestInit = {}, retried = false, prefix = '/api/v1/banking'): Promise<T> {
  const t = await token(user, retried);
  let res: Response;
  try {
    res = await fetch(apiUrl() + prefix + path, {
      ...init,
      headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${t}`, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch {
    throw new BankError(503, 'Diraco Pay can’t be reached right now. Please try again in a moment.');
  }
  if (res.status === 401 && !retried) return call<T>(user, path, init, true, prefix);
  return answer<T>(res);
}

/** A call whose answer is a file (text) rather than JSON, such as a CSV statement. */
async function callText(user: PayUser, path: string, retried = false, prefix = '/api/v1/banking'): Promise<string> {
  const t = await token(user, retried);
  let res: Response;
  try {
    res = await fetch(apiUrl() + prefix + path, { headers: { accept: 'text/csv', authorization: `Bearer ${t}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new BankError(503, 'Diraco Pay can’t be reached right now. Please try again in a moment.');
  }
  if (res.status === 401 && !retried) return callText(user, path, true, prefix);
  if (!res.ok) await answer<never>(res);
  return res.text();
}

/** The body of a backend answer, or a BankError with the message and the per-field errors it gave. */
export async function answer<T>(res: Response): Promise<T> {
  const text = await res.text();
  const body = text ? safeJson(text) : null;
  if (!res.ok) {
    const e = (body as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null)?.error;
    const fields: Record<string, string> = {};
    if (e?.details && typeof e.details === 'object')
      for (const [k, v] of Object.entries(e.details)) fields[k] = Array.isArray(v) ? String(v[0]) : String(v);
    throw new BankError(res.status, e?.message || 'Something went wrong. Please try again.', e?.code ?? null, fields);
  }
  return body as T;
}

/** A call the Pay site makes as itself (service key), for people who aren't signed in: payers of a payment link. */
async function service<T>(path: string, init: RequestInit = {}): Promise<T> {
  const api = backend();
  if (!api) throw new BankError(503, 'Diraco Pay payments aren’t connected on this server yet.');
  let res: Response;
  try {
    res = await fetch(`${api.url}/api/v1/diraco-pay${path}`, {
      ...init,
      headers: { accept: 'application/json', 'content-type': 'application/json', 'X-Diraco-Pay-Key': api.key },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch {
    throw new BankError(503, 'Diraco Pay can’t be reached right now. Please try again in a moment.');
  }
  return answer<T>(res);
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
const ref = (r: string) => encodeURIComponent(r);

export const bank = {
  memberships: (u: PayUser) => call<BankMembership[]>(u, '/customers'),
  register: (u: PayUser, input: { legalName: string; dateOfBirth: string; countryCode: string; currency: string; phone?: string }) =>
    call<BankCustomer>(u, '/customers', post({ type: 'personal', displayName: input.legalName, ...input })),
  overview: (u: PayUser, r: string) => call<BankOverview>(u, `/customers/${ref(r)}/overview`),
  accounts: (u: PayUser, r: string) => call<BankAccount[]>(u, `/customers/${ref(r)}/accounts`),
  openAccount: (u: PayUser, r: string, currency: string, name: string) => call<BankAccount>(u, `/customers/${ref(r)}/accounts`, post({ currency, name })),
  activity: (u: PayUser, r: string, q: { accountId?: string; page?: number; pageSize?: number } = {}) => {
    const p = new URLSearchParams();
    if (q.accountId) p.set('accountId', q.accountId);
    p.set('page', String(q.page ?? 1));
    p.set('pageSize', String(q.pageSize ?? 25));
    return call<BankPage<BankActivity>>(u, `/customers/${ref(r)}/activity?${p}`);
  },
  receive: (u: PayUser, r: string, accountId: string) => call<BankReceive>(u, `/customers/${ref(r)}/accounts/${ref(accountId)}/receive`),
  testDeposit: (u: PayUser, r: string, accountId: string, amount: string, network: string) =>
    call<BankActivity>(u, `/customers/${ref(r)}/accounts/${ref(accountId)}/simulate-deposit`, post({ amount, network })),
  beneficiaries: (u: PayUser, r: string) => call<BankBeneficiary[]>(u, `/customers/${ref(r)}/beneficiaries`),
  addBeneficiary: (u: PayUser, r: string, input: Record<string, string>) => call<BankBeneficiary>(u, `/customers/${ref(r)}/beneficiaries`, post(input)),
  quote: (u: PayUser, r: string, sellCurrency: string, buyCurrency: string, sellAmount: string) =>
    call<BankQuote>(u, `/customers/${ref(r)}/quotes`, post({ sellCurrency, buyCurrency, sellAmount })),
  transfer: (u: PayUser, r: string, input: Record<string, unknown>, idempotencyKey?: string) =>
    call<BankTransfer>(u, `/customers/${ref(r)}/transfers`, post({ ...input, idempotencyKey: idempotencyKey || randomUUID() })),
  statement: (u: PayUser, r: string, accountId: string, from?: string, to?: string) =>
    call<BankStatement>(u, `/customers/${ref(r)}/accounts/${ref(accountId)}/statement?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) })}`),
  /** The statement of one account for a period as a CSV file, for downloading. */
  statementCsv: (u: PayUser, r: string, accountId: string, from: string, to: string) =>
    callText(u, `/customers/${ref(r)}/accounts/${ref(accountId)}/statement?${new URLSearchParams({ from, to, format: 'csv' })}`),
  transfers: (u: PayUser, r: string) => call<BankPage<BankTransfer>>(u, `/customers/${ref(r)}/transfers?page=1&pageSize=50`),
  transferById: (u: PayUser, r: string, id: string) => call<BankTransfer>(u, `/customers/${ref(r)}/transfers/${ref(id)}`),
  cards: (u: PayUser, r: string) => call<BankCard[]>(u, `/customers/${ref(r)}/cards`),
  orderCard: (u: PayUser, r: string, accountId: string, form: 'virtual' | 'physical', design: string | null = null) =>
    call<BankCard>(u, `/customers/${ref(r)}/cards`, post({ accountId, form, design })),
  cardDesign: (u: PayUser, r: string, id: string, design: string) =>
    call<BankCard>(u, `/customers/${ref(r)}/cards/${ref(id)}/design`, { method: 'PUT', body: JSON.stringify({ design }) }),
  cardAction: (u: PayUser, r: string, id: string, action: 'freeze' | 'unfreeze' | 'activate' | 'cancel') =>
    call<BankCard>(u, `/customers/${ref(r)}/cards/${ref(id)}/${action}`, post({})),
  registerBusiness: (u: PayUser, input: { legalName: string; displayName: string; registrationNumber: string; countryCode: string; currency: string; phone?: string }) =>
    call<BankCustomer>(u, '/customers', post({ type: 'business', ...input })),
  updateProfile: (u: PayUser, r: string, input: { displayName?: string; phone?: string; dualApprovalThreshold?: string }) =>
    call<BankCustomer>(u, `/customers/${ref(r)}`, { method: 'PATCH', body: JSON.stringify(input) }),
  customer: (u: PayUser, r: string) => call<BankCustomer & { dualApprovalThreshold?: string | null }>(u, `/customers/${ref(r)}`),
  members: (u: PayUser, r: string) => call<BankMember[]>(u, `/customers/${ref(r)}/members`),
  addMember: (u: PayUser, r: string, email: string, role: string) => call<BankMember>(u, `/customers/${ref(r)}/members`, post({ email, role })),
  updateMember: (u: PayUser, r: string, id: string, role: string) =>
    call<BankMember>(u, `/customers/${ref(r)}/members/${ref(id)}`, { method: 'PATCH', body: JSON.stringify({ role }) }),
  removeMember: (u: PayUser, r: string, id: string) => call<null>(u, `/customers/${ref(r)}/members/${ref(id)}`, { method: 'DELETE' }),
  pendingTransfers: (u: PayUser, r: string) => call<BankPage<BankTransfer>>(u, `/customers/${ref(r)}/transfers?status=pending_approval&page=1&pageSize=20`),
  decide: (u: PayUser, r: string, id: string, decision: 'approve' | 'reject', note?: string) =>
    call<BankTransfer>(u, `/customers/${ref(r)}/transfers/${ref(id)}/${decision}`, post({ note })),
  paymentLinks: (u: PayUser, r: string) => call<BankPaymentLink[]>(u, `/customers/${ref(r)}/payment-links`),
  createLink: (u: PayUser, r: string, input: { accountId: string; title: string; description?: string; amount?: string; reusable: boolean; acceptCard: boolean; acceptCrypto: boolean; expiresInDays?: number }) =>
    call<BankPaymentLink>(u, `/customers/${ref(r)}/payment-links`, post(input)),
  cancelLink: (u: PayUser, r: string, id: string) => call<BankPaymentLink>(u, `/customers/${ref(r)}/payment-links/${ref(id)}/cancel`, post({})),
  sales: (u: PayUser, r: string) => call<BankSales>(u, `/customers/${ref(r)}/sales`),
  salesPayments: (u: PayUser, r: string, page = 1, linkId?: string) =>
    call<BankPage<BankLinkPayment>>(u, `/customers/${ref(r)}/sales/payments?page=${page}&pageSize=25${linkId ? `&linkId=${ref(linkId)}` : ''}`),
  refundSale: (u: PayUser, r: string, id: string, reason?: string) =>
    call<BankLinkPayment>(u, `/customers/${ref(r)}/sales/payments/${ref(id)}/refund`, post({ reason })),
  testCardPayment: (u: PayUser, r: string, id: string, amount: string, merchant: string) =>
    call<{ status: string; declineReason: string | null; amount: string; currency: string }>(u, `/customers/${ref(r)}/cards/${ref(id)}/simulate-payment`,
      post({ amount, merchant, idempotencyKey: randomUUID() }))
};

/** For payers of a payment link (no sign-in): the link, and paying it. */
export const links = {
  get: (code: string) => service<PublicLink>(`/links/${encodeURIComponent(code)}`),
  pay: (code: string, input: { method: string; payerName: string; payerEmail?: string; amount?: string; asset?: string; network?: string }, idempotencyKey: string) =>
    service<LinkReceipt>(`/links/${encodeURIComponent(code)}/pay`, post({ ...input, idempotencyKey }))
};

/** The customer the payer is working in (Personal or one of their businesses), chosen with the switch. */
export const CUSTOMER_COOKIE = 'diraco_pay_customer';

export function chooseCustomer(list: BankMembership[], chosen: string | undefined | null): BankMembership | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list.find((m) => m.reference === chosen && m.status !== 'closed') ?? pickCustomer(list);
}

/** The signed-in payer's current customer, as the switch left it; for form actions. */
export async function currentCustomer(user: PayUser, cookies: Cookies): Promise<BankMembership | null> {
  return chooseCustomer(await bank.memberships(user), cookies.get(CUSTOMER_COOKIE));
}

/** The payer's own banking customer: their personal one if there is one, else the first. */
export function pickCustomer(list: BankMembership[]): BankMembership | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list.find((m) => m.type === 'personal') ?? list[0];
}

/** Calls the DIRO payment platform (/api/v1/diro) with the signed-in payer's banking token. */
export const diroCall = <T>(user: PayUser, path: string, init: RequestInit = {}) => call<T>(user, path, init, false, '/api/v1/diro');
export const diroText = (user: PayUser, path: string) => callText(user, path, false, '/api/v1/diro');
