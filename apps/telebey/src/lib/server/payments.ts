import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ApiOrder } from './telebeyStore';

const CARD_DOWN = 'Card payment isn’t working right now. Your order is saved, so try again in a few minutes.';

/** Flat delivery price in cents, or null when nobody has set one. */
export function deliveryCents(): number | null {
  const raw = process.env.DELIVERY_FEE_CENTS?.trim();
  return raw && /^\d{1,7}$/.test(raw) ? Number(raw) : null;
}

/** Card payment is on once both Stripe keys and the delivery price are set. */
export function cardPaymentsOn(): boolean {
  return !!process.env.STRIPE_SECRET_KEY?.trim() && !!process.env.STRIPE_WEBHOOK_SECRET?.trim() && deliveryCents() !== null;
}

/** A Stripe payment page, as far as we need it. */
export interface StripeSession {
  id: string;
  url?: string | null;
  status?: 'open' | 'complete' | 'expired';
  payment_status?: string;
  payment_intent?: string | { status?: string } | null;
  amount_total?: number;
  currency?: string;
  expires_at?: number;
  metadata?: { order_id?: string };
}

async function askStripe(path: string, body?: URLSearchParams): Promise<{ status: number; body: (StripeSession & { error?: { message?: string } }) | null }> {
  const base = (process.env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/+$/, '');
  const res = await fetch(`${base}/v1/checkout/sessions${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY?.trim() ?? ''}` },
    body,
    signal: AbortSignal.timeout(15_000)
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as StripeSession | null };
}

/** Where somebody sees how their order goes on: the page they ordered it on. */
export function pageOf(order: ApiOrder, paid = false): string {
  const at = order.items.some((i) => i.homeId) ? '/homenet?' : order.businessId ? `/company?id=${order.businessId}&` : '/order-history?';
  return paid ? `${at}paid=${order.id}` : at.replace(/[?&]$/, '');
}

/** Opens a Stripe Checkout page for an unpaid order. */
export async function startCheckout(order: ApiOrder, origin: string): Promise<StripeSession & { url: string }> {
  const form = new URLSearchParams({
    mode: 'payment',
    client_reference_id: order.id,
    'metadata[order_id]': order.id,
    // When a card is refused, Stripe tells about the payment and not about the page. Then this says which order it is.
    'payment_intent_data[metadata][order_id]': order.id,
    success_url: origin + pageOf(order, true),
    cancel_url: origin + pageOf(order),
    expires_at: String(Math.floor(Date.now() / 1000) + 3600)
  });
  if (order.userEmail) form.set('customer_email', order.userEmail);
  order.items.filter((i) => i.unitPrice > 0).forEach((i, n) => {
    form.set(`line_items[${n}][quantity]`, String(i.quantity));
    form.set(`line_items[${n}][price_data][currency]`, order.currency.toLowerCase());
    form.set(`line_items[${n}][price_data][unit_amount]`, String(i.unitPrice));
    form.set(`line_items[${n}][price_data][product_data][name]`, `${i.productName}, ${i.variantName}`);
  });
  const { status, body } = await askStripe('', form);
  if (status >= 300 || !body?.url) {
    console.error('Stripe checkout failed:', status, body?.error?.message);
    throw new Error(CARD_DOWN);
  }
  return { ...body, url: body.url };
}

/** How a payment page stands now, or null when Stripe doesn't know it. */
export async function readCheckout(id: string): Promise<StripeSession | null> {
  const { status, body } = await askStripe(`/${encodeURIComponent(id)}?expand[]=payment_intent`);
  if (status === 404) return null;
  if (status >= 300 || !body) throw new Error(CARD_DOWN);
  return body;
}

/** Closes a payment page. Stripe refuses once somebody has paid on it. */
export async function closeCheckout(id: string): Promise<boolean> {
  return (await askStripe(`/${encodeURIComponent(id)}/expire`, new URLSearchParams())).status < 300;
}

export const verifyWebhook = (payload: string, header: string | null) => verifySigned(payload, header, process.env.STRIPE_WEBHOOK_SECRET);

/** Gives money back on the card. The key makes a repeated call harmless. Returns Stripe's refund id. */
export async function refundCard(sessionId: string, cents: number, key: string): Promise<string> {
  const base = (process.env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/+$/, '');
  const call = async (path: string, form?: URLSearchParams) => {
    const res = await fetch(`${base}${path}`, {
      method: form ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY?.trim() ?? ''}`, ...(form ? { 'idempotency-key': key } : {}) },
      body: form,
      signal: AbortSignal.timeout(15_000)
    });
    const body = (await res.json().catch(() => null)) as { id?: string; payment_intent?: string; error?: { message?: string } } | null;
    if (!res.ok || !body) throw new Error(`Stripe refused the refund: ${body?.error?.message ?? `HTTP ${res.status}`}`);
    return body;
  };
  const { payment_intent } = await call(`/v1/checkout/sessions/${encodeURIComponent(sessionId)}`);
  if (!payment_intent) throw new Error('Stripe has no payment for this order.');
  const refund = await call('/v1/refunds', new URLSearchParams({ payment_intent, amount: String(cents) }));
  return refund.id ?? '';
}

/** Checks a signature in Stripe's format on a webhook call: HMAC over "timestamp.body", at most 5 minutes old. */
export function verifySigned(payload: string, header: string | null, key: string | undefined): boolean {
  const secret = key?.trim();
  if (!secret || !header) return false;
  const parts = header.split(',').map((p) => p.split('=', 2));
  const time = parts.find(([k]) => k === 't')?.[1] ?? '';
  if (!/^\d+$/.test(time) || Math.abs(Date.now() / 1000 - Number(time)) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${time}.${payload}`).digest();
  return parts.some(([k, v]) => {
    if (k !== 'v1' || !/^[0-9a-f]{64}$/.test(v ?? '')) return false;
    return timingSafeEqual(Buffer.from(v, 'hex'), expected);
  });
}
