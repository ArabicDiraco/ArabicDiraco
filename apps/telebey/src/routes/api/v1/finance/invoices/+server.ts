import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { issueSequentialInvoice, listFinancialInvoices, type FinancialInvoice } from '$lib/server/finance/invoicingAndRecon';
import { convertCurrencyMinor, CURRENCY_TABLE, normalizeCurrency } from '$lib/server/finance/multiCurrency';

/** GET /api/v1/finance/invoices — Sequential invoices/credit notes (Finance) or public FX conversion (?convert=...). */
export const GET: RequestHandler = async (event) => {
  const convertAmt = event.url.searchParams.get('convert');
  if (convertAmt !== null) {
    try {
      const from = normalizeCurrency(event.url.searchParams.get('from') ?? 'USD');
      const to = normalizeCurrency(event.url.searchParams.get('to') ?? 'SAR');
      const conversion = convertCurrencyMinor(Number(convertAmt), from, to);
      return v1Ok(event, { conversion, currencies: CURRENCY_TABLE }, 200, { 'cache-control': 'public, max-age=60' });
    } catch (err) {
      return v1Error(event, 400, 'FX_ERROR', err instanceof Error ? err.message : 'Invalid currency conversion.');
    }
  }

  if (!canLocals(event.locals, 'billing:read_all') && !canLocals(event.locals, 'finance:approve')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Finance or Admin role required.');
  }
  const invoices = await listFinancialInvoices(100);
  return v1Ok(event, { count: invoices.length, currencies: CURRENCY_TABLE, invoices }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/finance/invoices — Issue sequential customer/business/reseller invoice or credit note with GL posting. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'finance:approve') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires finance:approve permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    documentType?: FinancialInvoice['documentType'];
    counterpartyRef?: string;
    counterpartyName?: string;
    countryCode?: string;
    currency?: string;
    subtotalMinor?: number;
    vatRatePct?: number;
    referenceId?: string;
  };
  if (!body.documentType || !body.counterpartyRef || !body.counterpartyName || !body.subtotalMinor) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'documentType, counterpartyRef, counterpartyName, and subtotalMinor are required.');
  }

  try {
    const invoice = await issueSequentialInvoice({
      documentType: body.documentType,
      counterpartyRef: body.counterpartyRef,
      counterpartyName: body.counterpartyName,
      countryCode: body.countryCode ?? 'SA',
      currency: body.currency ?? 'SAR',
      subtotalMinor: body.subtotalMinor,
      vatRatePct: body.vatRatePct ?? 15,
      referenceId: body.referenceId,
      actor: event.locals.admin?.name || event.locals.admin?.id || 'finance'
    });
    return v1Ok(event, { invoice }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'INVOICE_ERROR', err instanceof Error ? err.message : 'Invoice creation failed.');
  }
};
