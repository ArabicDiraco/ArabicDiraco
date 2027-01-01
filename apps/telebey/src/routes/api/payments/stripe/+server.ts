import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bookPayment } from '$lib/server/cardPayment';
import { wrongSeal } from '$lib/server/watch';
import { verifyWebhook, type StripeSession } from '$lib/server/payments';
import { notifyPaymentFailed } from '$lib/server/slack/client';

export const POST: RequestHandler = async (event) => {
  const { request } = event;
  const payload = await request.text();
  if (!verifyWebhook(payload, request.headers.get('stripe-signature'))) {
    wrongSeal(event, 'Stripe');
    return json({ error: 'Bad signature.' }, { status: 400 });
  }

  const news = JSON.parse(payload) as {
    type: string;
    data: { object: StripeSession & { last_payment_error?: { message?: string }; amount?: number } };
  };

  if (news.type === 'checkout.session.completed' || news.type === 'checkout.session.async_payment_succeeded') {
    await bookPayment(news.data.object);
  } else if (news.type === 'checkout.session.async_payment_failed' || news.type === 'payment_intent.payment_failed') {
    // Not for a payment page that ran out: then nobody tried to pay.
    const obj = news.data.object;
    void notifyPaymentFailed({
      orderId: obj.metadata?.order_id ?? '',
      payment: obj.id ?? 'unknown',
      reason: obj.last_payment_error?.message ?? 'The bank said no after the customer left the page.',
      amountCents: obj.amount_total ?? obj.amount,
      currency: obj.currency ?? 'USD'
    }).catch((err) => console.error('[slack]', err));
  }

  return json({ received: true });
};
