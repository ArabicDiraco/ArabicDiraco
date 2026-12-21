import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { bank, BankError, currentCustomer } from '$lib/server/bank';
import type { BankLinkPayment, BankPage, BankPaymentLink, BankSales } from '$lib/bank';

/** Sales of a business: totals, sales per day and every payment received through links and QR codes, filterable by link. */
export const load: PageServerLoad = async ({ parent, locals, url }) => {
  const { overview, membership } = await parent();
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const linkId = url.searchParams.get('link') || undefined;
  const none = { sales: null as BankSales | null, payments: null as BankPage<BankLinkPayment> | null, links: [] as BankPaymentLink[], linkId: linkId ?? null };
  if (!locals.user || overview?.customer.status !== 'active' || membership?.type !== 'business') return none;
  const u = locals.user, r = overview.customer.reference;
  const [sales, payments, links] = await Promise.all([
    bank.sales(u, r).catch(() => null),
    bank.salesPayments(u, r, page, linkId).catch(() => null),
    bank.paymentLinks(u, r).catch(() => [] as BankPaymentLink[])
  ]);
  return { sales, payments, links, linkId: linkId ?? null };
};

export const actions: Actions = {
  /** Refunds a card sale in full. Owners, admins and approvers; the backend checks the role and that the money is still there. */
  refund: async ({ request, locals, cookies }) => {
    if (!locals.user) return fail(401, { message: 'Sign in first.' });
    const f = await request.formData();
    try {
      const m = await currentCustomer(locals.user, cookies);
      if (!m) return fail(400, { message: 'Open your Diraco account first.' });
      const reason = String(f.get('reason') ?? '').trim().slice(0, 140) || undefined;
      const sale = await bank.refundSale(locals.user, m.reference, String(f.get('id') ?? ''), reason);
      return { refunded: `${sale.refunded} ${sale.currency} went back to ${sale.payerName}.` };
    } catch (e) {
      if (e instanceof BankError) return fail(e.status >= 500 ? 503 : 400, { message: e.message });
      throw e;
    }
  }
};
