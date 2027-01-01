import type { RequestHandler } from './$types';
import { v1Ok } from '$lib/server/apiV1';
import { cardPaymentsOn, deliveryCents } from '$lib/server/payments';

/** /api/v1/payments — Exposes safe payment provider status (test vs live mode, zero secret values). */
export const GET: RequestHandler = async (event) => {
  const stripeKey = (process.env.STRIPE_SECRET_KEY ?? '').trim();
  const mode = !stripeKey ? 'disabled' : stripeKey.startsWith('sk_live_') ? 'live' : 'test';
  return v1Ok(
    event,
    {
      provider: 'stripe',
      enabled: cardPaymentsOn(),
      mode,
      deliveryFeeCents: deliveryCents(),
      humanApprovalRequiredForRefunds: true,
      checkoutEndpoint: '/api/v1/orders'
    },
    200,
    { 'cache-control': 'public, max-age=30' }
  );
};
