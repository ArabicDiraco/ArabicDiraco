import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  creditCustomerWalletRefund,
  deductCustomerWallet,
  fundCustomerWallet,
  getCustomerWalletStatement
} from '$lib/server/finance/customerWallet';

/** GET /api/v1/finance/wallet — Double-entry-backed prepaid customer service balance & statement. */
export const GET: RequestHandler = async (event) => {
  const isFinance = canLocals(event.locals, 'billing:read_all') || canLocals(event.locals, 'finance:approve');
  const user = event.locals.user;
  if (!user && !isFinance) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const targetUserId = isFinance && event.url.searchParams.get('userId') ? event.url.searchParams.get('userId')! : user?.id ?? '';
  if (!targetUserId) return v1Error(event, 400, 'VALIDATION_ERROR', 'userId query parameter is required for admin lookup.');

  try {
    const currency = event.url.searchParams.get('currency') ?? 'SAR';
    const statement = await getCustomerWalletStatement(targetUserId, currency);
    return v1Ok(event, { wallet: statement }, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'WALLET_ERROR', err instanceof Error ? err.message : 'Could not read wallet.');
  }
};

/** POST /api/v1/finance/wallet — Authorized double-entry wallet funding, deduction, or approved refund credit. */
export const POST: RequestHandler = async (event) => {
  const isFinance = canLocals(event.locals, 'finance:approve') || canLocals(event.locals, 'system:config');
  if (!isFinance) {
    return v1Error(event, 403, 'FORBIDDEN', 'Finance/Admin authorization required to post wallet ledger movements.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'fund' | 'deduct' | 'refund_credit';
    userId?: string;
    amountMinor?: number;
    currency?: string;
    referenceId?: string;
    gatewayCode?: string;
    description?: string;
  };
  if (!body.action || !body.userId || !body.amountMinor || !body.referenceId) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'action, userId, amountMinor, and referenceId are required.');
  }
  const actor = event.locals.admin?.name || event.locals.admin?.id || 'finance';

  try {
    if (body.action === 'fund') {
      const res = await fundCustomerWallet({
        userId: body.userId,
        amountMinor: body.amountMinor,
        currency: body.currency ?? 'SAR',
        referenceId: body.referenceId,
        gatewayCode: body.gatewayCode,
        actor
      });
      return v1Ok(event, res, 201, { 'cache-control': 'private, no-store' });
    }
    if (body.action === 'deduct') {
      const res = await deductCustomerWallet({
        userId: body.userId,
        amountMinor: body.amountMinor,
        currency: body.currency ?? 'SAR',
        referenceId: body.referenceId,
        description: body.description,
        actor
      });
      return v1Ok(event, res, 200, { 'cache-control': 'private, no-store' });
    }
    const res = await creditCustomerWalletRefund({
      userId: body.userId,
      amountMinor: body.amountMinor,
      currency: body.currency ?? 'SAR',
      referenceId: body.referenceId,
      reason: body.description,
      actor
    });
    return v1Ok(event, res, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'WALLET_LEDGER_ERROR', err instanceof Error ? err.message : 'Wallet ledger entry failed.');
  }
};
