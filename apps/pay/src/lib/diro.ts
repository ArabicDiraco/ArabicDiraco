/** Shapes of the DIRO payment platform (/api/v1/diro) as the Pay site's dashboard uses them. Amounts are minor units (cents). */

export type DiroMode = 'test' | 'live';

export interface DiroRefund { id: string; paymentId: string; amount: number; currency: string; status: string; reason: string | null; createdAt: string }
export interface DiroTransition { from: string; to: string; source: string; providerStatus: string | null; note: string | null; at: string }

export interface DiroPayment {
  id: string; mode: DiroMode; status: string; amount: number; currency: string; amountDisplay: string; method: string | null; provider: string;
  description: string; reference: string | null; checkoutUrl: string | null; amountRefunded: number; amountDisputed: number; merchantName: string;
  customerId: string | null; source: string; paymentRequestId: string | null; providerPaymentId: string | null; failureCode: string | null;
  failureMessage: string | null; createdAt: string; updatedAt: string; paidAt: string | null; expiresAt: string | null;
  refunds?: DiroRefund[] | null; history?: DiroTransition[] | null;
}

export interface DiroPage<T> { items: T[]; total: number; page: number; pageSize: number }

export interface DiroTotal { currency: string; gross: number; refunded: number; disputed: number; fees: number; net: number; count: number; pendingSettlement: number }

export interface DiroOverview {
  mode: DiroMode; totals: DiroTotal[]; days: { day: string; currency: string; gross: number; count: number }[]; byStatus: Record<string, number>;
  recent: DiroPayment[]; openRequests: number; activeKeys: number; endpoints: number; failedDeliveries: number; notice: string;
}

export interface DiroRequest {
  id: string; mode: DiroMode; status: string; amount: number; currency: string; amountDisplay: string; description: string; requesterName: string;
  payerEmail: string | null; expiresAt: string; paymentId: string | null; createdAt: string; payUrl: string; kind: 'request' | 'link';
  title: string | null; openAmount: boolean; reusable: boolean; paymentCount: number; note: string | null;
  /** The secret token, when this is the account's personal pay link (diro.../t/{token}). */
  payToken?: string | null;
}

export interface DiroApiKey { id: string; name: string; mode: DiroMode; kind: 'secret' | 'publishable'; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null; expiresAt: string | null }
export interface DiroEndpoint { id: string; mode: DiroMode; url: string; events: string[]; status: string; secretPrefix: string; description: string | null; createdAt: string }
export interface DiroDelivery {
  id: string; eventId: string; eventType: string; endpointId: string; url: string; status: string; attempts: number; responseStatus: number | null;
  durationMs: number | null; lastError: string | null; nextAttemptAt: string; deliveredAt: string | null; createdAt: string;
}
export interface DiroSettlement { id?: string; provider: string; providerSettlementId: string; amount: number; currency: string; mode: string; settledAt: string }

export const DIRO_EVENTS = ['payment.created', 'payment.pending', 'payment.processing', 'payment.authorized', 'payment.paid', 'payment.failed',
  'payment.cancelled', 'payment.expired', 'payment.partially_refunded', 'payment.refunded', 'payment.disputed', 'payment_request.created',
  'payment_request.paid'] as const;

/** 2500 EUR -> "€25.00". */
export function diroMoney(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}

/** "25", "25.5", "25,50" -> 2550 cents; null for anything else. */
export function toMinor(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null;
  const [w, f = ''] = t.split('.');
  return Number(w) * 100 + Number((f + '00').slice(0, 2));
}

const PAID = new Set(['paid', 'partially_refunded', 'refunded', 'disputed']);
export const diroIsPaid = (status: string) => PAID.has(status);

/** Plain words for a status; pending is never shown as paid. */
export function statusLabel(status: string): string {
  return ({ created: 'Created', pending: 'Waiting for payer', processing: 'Processing', authorized: 'Authorised', paid: 'Paid', failed: 'Failed',
    cancelled: 'Cancelled', expired: 'Expired', partially_refunded: 'Partly refunded', refunded: 'Refunded', disputed: 'Disputed', open: 'Open',
    declined: 'Declined', delivered: 'Delivered', dead: 'Gave up', active: 'Active' } as Record<string, string>)[status] ?? status;
}

/** How much of a payment can still be refunded. */
export const refundable = (p: Pick<DiroPayment, 'status' | 'amount' | 'amountRefunded' | 'amountDisputed'>) =>
  diroIsPaid(p.status) && p.status !== 'refunded' ? Math.max(0, p.amount - p.amountRefunded - p.amountDisputed) : 0;
