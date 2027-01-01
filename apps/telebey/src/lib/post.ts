import { get } from 'svelte/store';
import { t } from '$lib/i18n';

/** Sends something to our own API. `error` is what to show, in the page's language, and empty when it worked. */
export async function post<T = Record<string, unknown>>(url: string, body: unknown = {}, method = 'POST'): Promise<{ error: string; status: number; body: Partial<T> }> {
  try {
    const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const answer = await res.json().catch(() => ({}));
    return { error: res.ok ? '' : get(t)(answer.error || 'That didn’t work. Try again.'), status: res.status, body: answer };
  } catch {
    return { error: get(t)('We couldn’t reach Telebey. Check your connection and try again.'), status: 0, body: {} };
  }
}

/** Opens Stripe's page for an order that was just made. Gives back what to show when that doesn't work; the order is saved either way. */
export async function payFor(orderId: string): Promise<string> {
  const { body, error } = await post<{ url: string }>(`/api/telebey/orders/${orderId}/pay`);
  if (body.url) location.href = body.url;
  return error;
}
