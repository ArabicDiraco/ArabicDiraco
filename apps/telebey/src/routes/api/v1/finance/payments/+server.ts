import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  assertNoRawCardData,
  initiateOrchestratedPayment,
  listPaymentIntents,
  PAYMENT_GATEWAY_CATALOG,
  transitionPaymentIntent,
  type PaymentGatewayId
} from '$lib/server/finance/paymentOrchestrator';
import { validateIdempotencyKey } from '$lib/server/idempotency';

/** GET /api/v1/finance/payments — Regional payment gateway catalog (8 adapters) + Admin payment intent history. */
export const GET: RequestHandler = async (event) => {
  const isFinance = canLocals(event.locals, 'billing:read_all') || canLocals(event.locals, 'finance:approve');
  const intents = isFinance ? await listPaymentIntents(50) : null;
  return v1Ok(
    event,
    {
      pciComplianceMode: 'SAQ-A Tokenized / Hosted Checkout Only (Zero Raw PAN/CVV Storage)',
      gateways: PAYMENT_GATEWAY_CATALOG,
      intents
    },
    200,
    { 'cache-control': isFinance ? 'private, no-store' : 'public, max-age=60' }
  );
};

/** POST /api/v1/finance/payments — PCI-guarded, idempotent payment initiation & lifecycle transitions (capture, refund, partial refund). */
export const POST: RequestHandler = async (event) => {
  const isFinance = canLocals(event.locals, 'finance:approve') || canLocals(event.locals, 'system:config');
  const user = event.locals.user;
  if (!user && !isFinance) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in or Finance role required.');

  const rawBody = (await event.request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    assertNoRawCardData(rawBody);
  } catch (err) {
    return v1Error(event, 400, 'PCI_RAW_CARD_DATA_PROHIBITED', err instanceof Error ? err.message : 'Raw card data prohibited.');
  }

  const mode = String(rawBody.mode ?? 'initiate');
  const actor = event.locals.admin?.name ?? user?.email ?? 'system';

  try {
    if (mode === 'transition') {
      if (!isFinance) return v1Error(event, 403, 'FORBIDDEN', 'Finance approval role required for capture/refund transitions.');
      const paymentId = String(rawBody.paymentId ?? '');
      const action = String(rawBody.action ?? '') as 'authorize' | 'capture' | 'fail' | 'cancel' | 'refund';
      if (!paymentId || !action) return v1Error(event, 400, 'VALIDATION_ERROR', 'paymentId and action are required.');
      const updated = await transitionPaymentIntent({
        paymentId,
        action,
        refundAmountMinor: rawBody.refundAmountMinor !== undefined ? Number(rawBody.refundAmountMinor) : undefined,
        actor
      });
      return v1Ok(event, { intent: updated }, 200, { 'cache-control': 'private, no-store' });
    }

    const idemKey = validateIdempotencyKey(event.request.headers.get('idempotency-key')) ?? String(rawBody.idempotencyKey ?? '');
    if (!idemKey || idemKey.length < 8) {
      return v1Error(event, 400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header (>= 8 chars) is required for payment initiation.');
    }

    const result = await initiateOrchestratedPayment({
      idempotencyKey: idemKey,
      customerRef: isFinance && rawBody.customerRef ? String(rawBody.customerRef) : user?.id ?? 'admin_test',
      countryCode: String(rawBody.countryCode ?? 'SA'),
      currency: String(rawBody.currency ?? 'SAR'),
      amountMinor: Number(rawBody.amountMinor ?? 0),
      paymentMethod: rawBody.paymentMethod ? String(rawBody.paymentMethod) : undefined,
      preferredGateway: rawBody.preferredGateway ? (String(rawBody.preferredGateway) as PaymentGatewayId) : undefined,
      actor
    });

    return v1Ok(event, result, result.replayed ? 200 : 201, {
      'cache-control': 'private, no-store',
      ...(result.replayed ? { 'x-idempotent-replayed': 'true' } : {})
    });
  } catch (err) {
    return v1Error(event, 400, 'PAYMENT_ORCHESTRATION_ERROR', err instanceof Error ? err.message : 'Payment operation failed.');
  }
};
