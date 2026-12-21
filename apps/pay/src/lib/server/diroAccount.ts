import { randomUUID } from 'node:crypto';
import type { PayUser } from '$lib/server/authFlow';
import { diroCall, diroText } from '$lib/server/bank';
import { staffCall } from '$lib/server/staff';
import type { DiroApiKey, DiroDelivery, DiroEndpoint, DiroMode, DiroOverview, DiroPage, DiroPayment, DiroRefund, DiroRequest, DiroSettlement } from '$lib/diro';

/**
 * A signed-in member's DIRO side of a banking customer (/api/v1/diro/accounts/{reference}): payments, refunds, links,
 * requests, API keys and webhooks. The backend checks the member's role for every call.
 */
const enc = encodeURIComponent;
const acct = (r: string) => `/accounts/${enc(r)}`;
const json = (body: unknown, idem?: string): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body),
  headers: idem ? { 'Idempotency-Key': idem } : {}
});

export const diroAccount = {
  overview: (u: PayUser, r: string, mode: DiroMode) => diroCall<DiroOverview>(u, `${acct(r)}/overview?mode=${mode}`),
  payments: (u: PayUser, r: string, mode: DiroMode, q: { status?: string; search?: string; page?: number } = {}) => {
    const p = new URLSearchParams({ mode, page: String(q.page ?? 1), pageSize: '25' });
    if (q.status) p.set('status', q.status);
    if (q.search) p.set('search', q.search);
    return diroCall<DiroPage<DiroPayment>>(u, `${acct(r)}/payments?${p}`);
  },
  payment: (u: PayUser, r: string, mode: DiroMode, id: string) => diroCall<DiroPayment>(u, `${acct(r)}/payments/${enc(id)}?mode=${mode}`),
  refund: (u: PayUser, r: string, mode: DiroMode, id: string, amount: number | undefined, reason: string | undefined, idem: string) =>
    diroCall<DiroRefund>(u, `${acct(r)}/payments/${enc(id)}/refund?mode=${mode}`, json({ amount, reason }, idem)),
  cancel: (u: PayUser, r: string, mode: DiroMode, id: string) => diroCall<DiroPayment>(u, `${acct(r)}/payments/${enc(id)}/cancel?mode=${mode}`, json({})),
  csv: (u: PayUser, r: string, mode: DiroMode) => diroText(u, `${acct(r)}/payments.csv?mode=${mode}`),
  settlements: (u: PayUser, r: string) => diroCall<DiroSettlement[]>(u, `${acct(r)}/settlements`),
  requests: (u: PayUser, r: string) => diroCall<DiroRequest[]>(u, `${acct(r)}/requests`),
  createLink: (u: PayUser, r: string, mode: DiroMode, input: { amount?: number; currency: string; title: string; description?: string; reusable: boolean; expiresInDays?: number }) =>
    diroCall<DiroRequest>(u, `${acct(r)}/links?mode=${mode}`, json(input, randomUUID())),
  createRequest: (u: PayUser, r: string, mode: DiroMode, input: { amount: number; currency: string; description: string; payer: string; expiresInDays?: number }) =>
    diroCall<DiroRequest>(u, `${acct(r)}/requests?mode=${mode}`, json(input, randomUUID())),
  /** The account's personal pay link (a reusable open-amount link at diro.../t/{secret token}), or null when it has none. */
  payLink: (u: PayUser, r: string, mode: DiroMode) => diroCall<{ payLink: DiroRequest | null }>(u, `${acct(r)}/pay-link?mode=${mode}`),
  /** Makes the pay link, or gives it a new token: the old address stops working. */
  newPayLink: (u: PayUser, r: string, mode: DiroMode) => diroCall<DiroRequest>(u, `${acct(r)}/pay-link?mode=${mode}`, json({})),
  cancelRequest: (u: PayUser, r: string, id: string) => diroCall<DiroRequest>(u, `${acct(r)}/requests/${enc(id)}/cancel`, json({})),
  keys: (u: PayUser, r: string) => diroCall<DiroApiKey[]>(u, `${acct(r)}/api-keys`),
  createKey: (u: PayUser, r: string, input: { name: string; mode: DiroMode; kind: 'secret' | 'publishable' }) =>
    diroCall<{ key: DiroApiKey; secret: string }>(u, `${acct(r)}/api-keys`, json(input)),
  rotateKey: (u: PayUser, r: string, id: string, graceHours: number) =>
    diroCall<{ key: DiroApiKey; secret: string }>(u, `${acct(r)}/api-keys/${enc(id)}/rotate?graceHours=${graceHours}`, json({})),
  revokeKey: (u: PayUser, r: string, id: string) => diroCall<null>(u, `${acct(r)}/api-keys/${enc(id)}`, { method: 'DELETE' }),
  webhooks: (u: PayUser, r: string) => diroCall<DiroEndpoint[]>(u, `${acct(r)}/webhooks`),
  createWebhook: (u: PayUser, r: string, mode: DiroMode, input: { url: string; events: string[]; description?: string }) =>
    diroCall<{ endpoint: DiroEndpoint; secret: string }>(u, `${acct(r)}/webhooks?mode=${mode}`, json(input)),
  deleteWebhook: (u: PayUser, r: string, id: string) => diroCall<null>(u, `${acct(r)}/webhooks/${enc(id)}`, { method: 'DELETE' }),
  rotateWebhook: (u: PayUser, r: string, id: string) => diroCall<{ endpoint: DiroEndpoint; secret: string }>(u, `${acct(r)}/webhooks/${enc(id)}/rotate-secret`, json({})),
  testWebhook: (u: PayUser, r: string, id: string) => diroCall<null>(u, `${acct(r)}/webhooks/${enc(id)}/test`, json({})),
  deliveries: (u: PayUser, r: string, status?: string) =>
    diroCall<DiroPage<DiroDelivery>>(u, `${acct(r)}/webhook-deliveries?page=1&pageSize=25${status ? `&status=${enc(status)}` : ''}`),
  retryDelivery: (u: PayUser, r: string, id: string) => diroCall<null>(u, `${acct(r)}/webhook-deliveries/${enc(id)}/retry`, json({}))
};

/** DIRO's operator side (/api/v1/diro/admin), with a staff member's own token (see staff.ts). The backend checks the staff permission; changes need a fresh authenticator code. */
const mfa = (code: string | undefined): Record<string, string> => (code ? { 'X-Diro-Mfa-Code': code } : {});
const adminPost = (body: unknown, code?: string): RequestInit => ({ method: 'POST', body: JSON.stringify(body), headers: mfa(code) });

export const diroAdmin = {
  overview: (u: string) => staffCall<DiroAdminOverview>(u, '/admin/overview'),
  health: (u: string) => staffCall<{ check: string; ok: boolean; detail: string }[]>(u, '/admin/health'),
  mfa: (u: string) => staffCall<{ enabled: boolean }>(u, '/admin/mfa'),
  mfaSetup: (u: string) => staffCall<{ secret: string; otpAuthUri: string }>(u, '/admin/mfa/setup', adminPost({})),
  mfaConfirm: (u: string, code: string) => staffCall<null>(u, '/admin/mfa/confirm', adminPost({ code })),
  providers: (u: string) => staffCall<DiroProviderStatus[]>(u, '/admin/providers'),
  switch: (u: string, input: { provider: string; mode: string; method?: string | null; enabled: boolean }, code: string) =>
    staffCall<DiroProviderStatus[]>(u, '/admin/providers/switch', adminPost(input, code)),
  payments: (u: string, q: { status?: string; provider?: string; mode?: string; search?: string; page?: number }) => {
    const p = new URLSearchParams({ page: String(q.page ?? 1), pageSize: '25' });
    for (const k of ['status', 'provider', 'mode', 'search'] as const) if (q[k]) p.set(k, q[k]!);
    return staffCall<DiroPage<DiroPayment>>(u, `/admin/payments?${p}`);
  },
  payment: (u: string, id: string) => staffCall<DiroPayment>(u, `/admin/payments/${enc(id)}`),
  reconcile: (u: string, id: string) => staffCall<DiroPayment>(u, `/admin/payments/${enc(id)}/reconcile`, adminPost({})),
  disputes: (u: string) => staffCall<{ id: string; paymentId: string; merchantName: string; provider: string; providerDisputeId: string; amount: number; currency: string; status: string; reason: string | null; createdAt: string }[]>(u, '/admin/disputes'),
  events: (u: string, outcome?: string) => staffCall<DiroPage<{ id: string; provider: string; eventId: string; type: string; objectId: string | null; outcome: string; detail: string | null; at: string }>>(u, `/admin/provider-events?page=1${outcome ? `&outcome=${enc(outcome)}` : ''}`),
  deliveries: (u: string, status?: string) => staffCall<DiroPage<DiroDelivery>>(u, `/admin/webhook-deliveries?page=1&pageSize=50${status ? `&status=${enc(status)}` : ''}`),
  retry: (u: string, id: string, code: string) => staffCall<null>(u, `/admin/webhook-deliveries/${enc(id)}/retry`, adminPost({}, code)),
  apiUsage: (u: string) => staffCall<{ id: string; merchant: string; name: string; mode: string; kind: string; prefix: string; lastUsedAtUtc: string | null; revokedAtUtc: string | null; createdAtUtc: string }[]>(u, '/admin/api-usage'),
  audit: (u: string) => staffCall<{ action: string; entityName: string; entityId: string; userEmail: string | null; at: string; detailsJson: string | null }[]>(u, '/admin/audit'),
  ledger: (u: string) => staffCall<{ balanced: boolean; transactions: number; problems: string[]; balances: { account: string; currency: string; balance: number }[] }>(u, '/admin/ledger'),
  settle: (u: string, merchant: string, input: { provider: string; providerSettlementId: string; amount: number; currency: string; mode: string; settledAt?: string }, code: string) =>
    staffCall<unknown>(u, `/admin/settlements/${enc(merchant)}`, adminPost(input, code))
};

export interface DiroProviderStatus { provider: string; mode: string; configured: boolean; enabled: boolean; liveApproved: boolean; methods: { method: string; enabled: boolean }[]; problem: string | null }
export interface DiroAdminOverview {
  merchants: number; customers: number; paymentsByStatus: Record<string, number>; volume: import('$lib/diro').DiroTotal[]; deliveriesPending: number;
  deliveriesDead: number; disputesOpen: number; failedLast24h: number; ledgerBalanced: boolean; providers: DiroProviderStatus[]; liveApproved: boolean;
}
