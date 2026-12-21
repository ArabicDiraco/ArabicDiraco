import { randomBytes, randomUUID } from 'node:crypto';
import { error, type Cookies } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { readInput, validate, CURRENCIES, type Currency, type PaymentDetails } from '$lib/payment';
import type { PayUser } from '$lib/server/authFlow';

/**
 * Diraco Pay's payments and receipts.
 *
 * With DIRACO_PAY_API_KEY set, receipts are recorded by the Diraco Pay backend (`backend/` in this repository,
 * endpoints `/api/v1/diraco-pay/receipts`) and a signed-in payer sees every receipt of their DIRACO account, on any
 * device. Without it, the site works on its own as before: receipts are kept only in a cookie on this browser.
 *
 * Either way the draft (what the payer filled in, between Pay and Review) and the payer's recent receipts are also
 * kept in HttpOnly cookies on the payer's own browser, so a signed-out payer still finds their receipts.
 * Personal details never go into a URL. No card details are ever collected by this site.
 *
 * TEST MODE: no payment provider is connected yet, so every receipt is a test receipt and no money moves.
 */

export const TEST_MODE = true;

const DRAFT_COOKIE = 'diraco_pay_draft';
const DRAFT_KEY_COOKIE = 'diraco_pay_draft_key';
const RECEIPTS_COOKIE = 'diraco_pay_receipts';
const MAX_RECEIPTS = 10;
const TIMEOUT_MS = 8000;

export interface Receipt extends PaymentDetails {
  id: string;
  status: 'Test' | 'Paid';
  createdAtUtc: string;
}

function secure(): boolean {
  return (env.PUBLIC_SITE_URL || process.env.PUBLIC_SITE_URL || '').startsWith('https:');
}

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decode<T>(value: string | undefined): T | null {
  if (!value) return null;
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Backend (Diraco Pay API)
// ---------------------------------------------------------------------------

interface Api {
  url: string;
  key: string;
}

/** The backend, when configured. The key is server-side only and never reaches the browser. */
export function backend(): Api | null {
  const key = env.DIRACO_PAY_API_KEY || '';
  if (key.length < 32) return null;
  const url = (env.DIRACO_PAY_API_URL || env.ARABICDIRACO_API_URL || 'http://localhost:5000').replace(/\/$/, '');
  return { url, key };
}

interface ApiReceipt {
  id: string;
  amount: number;
  currency: string;
  reference: string;
  payerName: string;
  payerEmail: string;
  note: string;
  status: string;
  createdAtUtc: string;
}

/** An answer of the backend as a receipt, checked: an answer is not trusted as it is. */
export function fromApi(r: ApiReceipt): Receipt | null {
  if (!r || typeof r.id !== 'string' || typeof r.amount !== 'number' || typeof r.createdAtUtc !== 'string') return null;
  if (!(CURRENCIES as readonly string[]).includes(r.currency)) return null;
  const created = r.createdAtUtc.endsWith('Z') || /[+-]\d\d:\d\d$/.test(r.createdAtUtc) ? r.createdAtUtc : r.createdAtUtc + 'Z';
  return {
    id: r.id,
    amount: r.amount,
    currency: r.currency as Currency,
    reference: String(r.reference ?? ''),
    payerName: String(r.payerName ?? ''),
    payerEmail: String(r.payerEmail ?? ''),
    note: String(r.note ?? ''),
    status: r.status === 'paid' ? 'Paid' : 'Test',
    createdAtUtc: new Date(created).toISOString()
  };
}

async function call<T>(api: Api, path: string, init: RequestInit = {}): Promise<{ status: number; body: T | null }> {
  const res = await fetch(api.url + path, {
    ...init,
    headers: { accept: 'application/json', 'content-type': 'application/json', 'X-Diraco-Pay-Key': api.key, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const body = res.headers.get('content-type')?.includes('json') ? ((await res.json()) as T) : null;
  return { status: res.status, body };
}

// ---------------------------------------------------------------------------
// Draft
// ---------------------------------------------------------------------------

export function saveDraft(cookies: Cookies, details: PaymentDetails) {
  const options = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: secure(), maxAge: 30 * 60 };
  cookies.set(DRAFT_COOKIE, encode(details), options);
  // One key per confirmation: a double click or a retry of the same draft never pays twice.
  cookies.set(DRAFT_KEY_COOKIE, randomUUID().replace(/-/g, ''), options);
}

/** The draft, checked again: a cookie is never trusted as it is. */
export function readDraft(cookies: Cookies): PaymentDetails | null {
  const raw = decode<Record<string, unknown>>(cookies.get(DRAFT_COOKIE));
  if (!raw) return null;
  const values = new Map(Object.entries(raw).map(([k, v]) => [k, typeof v === 'number' ? v.toFixed(2) : String(v ?? '')]));
  const { details } = validate(readInput({ get: (name) => values.get(name) ?? null }));
  return details;
}

export function clearDraft(cookies: Cookies) {
  cookies.delete(DRAFT_COOKIE, { path: '/', secure: secure() });
  cookies.delete(DRAFT_KEY_COOKIE, { path: '/', secure: secure() });
}

// ---------------------------------------------------------------------------
// Receipts
// ---------------------------------------------------------------------------

/** The receipts kept on this browser. */
export function readLocalReceipts(cookies: Cookies): Receipt[] {
  const list = decode<Receipt[]>(cookies.get(RECEIPTS_COOKIE));
  if (!Array.isArray(list)) return [];
  return list.filter((r) => r && typeof r.id === 'string' && typeof r.amount === 'number' && typeof r.createdAtUtc === 'string');
}

function keepLocal(cookies: Cookies, receipt: Receipt) {
  const list = [receipt, ...readLocalReceipts(cookies).filter((r) => r.id !== receipt.id)].slice(0, MAX_RECEIPTS);
  cookies.set(RECEIPTS_COOKIE, encode(list), { path: '/', httpOnly: true, sameSite: 'lax', secure: secure(), maxAge: 90 * 24 * 60 * 60 });
}

/** Newest first, each receipt once. */
export function mergeReceipts(...lists: Receipt[][]): Receipt[] {
  const seen = new Map<string, Receipt>();
  for (const r of lists.flat()) if (!seen.has(r.id)) seen.set(r.id, r);
  return [...seen.values()].sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc));
}

/**
 * The payer's receipts: with the backend and a signed-in payer, every receipt of their DIRACO account plus the
 * ones on this browser; otherwise the ones on this browser. If the backend can't be reached, this browser's.
 */
export async function readReceipts(cookies: Cookies, user: PayUser | null): Promise<Receipt[]> {
  const local = readLocalReceipts(cookies);
  const api = backend();
  if (!api || !user) return local;
  try {
    const { status, body } = await call<ApiReceipt[]>(api, `/api/v1/diraco-pay/receipts?centralUserId=${encodeURIComponent(user.id)}&take=500`);
    if (status !== 200 || !Array.isArray(body)) return local;
    return mergeReceipts(body.map(fromApi).filter((r): r is Receipt => r !== null), local);
  } catch {
    return local;
  }
}

/**
 * One receipt. A signed-out payer only sees receipts kept on this browser: a receipt number alone never opens a
 * receipt elsewhere. A signed-in payer also sees the receipts of their DIRACO account from the backend.
 */
export async function findReceipt(cookies: Cookies, user: PayUser | null, id: string): Promise<Receipt | null> {
  const local = readLocalReceipts(cookies).find((r) => r.id === id) ?? null;
  const api = backend();
  if (!api || !user || !/^DP-[0-9A-F]{10}$/.test(id)) return local;
  try {
    const { status, body } = await call<ApiReceipt>(api, `/api/v1/diraco-pay/receipts/${id}?centralUserId=${encodeURIComponent(user.id)}`);
    return status === 200 && body ? (fromApi(body) ?? local) : local;
  } catch {
    return local;
  }
}

function newReceiptId(): string {
  return 'DP-' + randomBytes(5).toString('hex').toUpperCase();
}

/**
 * Confirms the payment. With the backend, the backend records the receipt (the same draft always gives the same
 * receipt); without it, a receipt is made here. In test mode no money moves either way.
 */
export async function confirm(cookies: Cookies, details: PaymentDetails, user: PayUser | null): Promise<Receipt> {
  const api = backend();
  let receipt: Receipt;
  if (api) {
    const idempotencyKey = cookies.get(DRAFT_KEY_COOKIE) || randomUUID().replace(/-/g, '');
    let answer: { status: number; body: ApiReceipt | null };
    try {
      answer = await call<ApiReceipt>(api, '/api/v1/diraco-pay/receipts', {
        method: 'POST',
        body: JSON.stringify({ ...details, centralUserId: user?.id ?? null, idempotencyKey })
      });
    } catch {
      error(503, 'Diraco Pay can’t be reached right now. Nothing was paid; please try again in a moment.');
    }
    const made = answer.status === 200 && answer.body ? fromApi(answer.body) : null;
    if (!made) error(502, 'The payment could not be recorded. Nothing was paid; please try again.');
    receipt = made;
  } else {
    receipt = { ...details, id: newReceiptId(), status: TEST_MODE ? 'Test' : 'Paid', createdAtUtc: new Date().toISOString() };
  }
  keepLocal(cookies, receipt);
  clearDraft(cookies);
  return receipt;
}
