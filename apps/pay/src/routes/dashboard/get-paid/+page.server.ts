import { fail } from '@sveltejs/kit';
import QRCode from 'qrcode';
import type { Actions, PageServerLoad } from './$types';
import { bank, BankError, currentCustomer } from '$lib/server/bank';
import type { BankPaymentLink } from '$lib/bank';
import { diroUrl, payUrl } from '$lib/server/diro';

/** The QR code of a payment link, as an SVG drawn on the server (near-black on white, quiet zone of one module). */
const qr = (url: string) => QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#121417', light: '#ffffff' } });

/** Get paid: the business's payment links and QR codes; `?show=CODE` opens one with its QR code. */
export const load: PageServerLoad = async ({ parent, locals, url }) => {
  const { overview, membership } = await parent();
  const base = { links: [] as BankPaymentLink[], shown: null as BankPaymentLink | null, qrSvg: null as string | null, diro: diroUrl() };
  if (!locals.user || overview?.customer.status !== 'active' || membership?.type !== 'business') return base;
  let links: BankPaymentLink[] = [];
  try {
    links = await bank.paymentLinks(locals.user, overview.customer.reference);
  } catch {
    return base;
  }
  const shown = links.find((l) => l.code === url.searchParams.get('show')) ?? null;
  return { ...base, links, shown, qrSvg: shown ? await qr(payUrl(shown.code)) : null };
};

export const actions: Actions = {
  create: async ({ request, locals, cookies }) => {
    if (!locals.user) return fail(401, { message: 'Sign in first.' });
    const f = await request.formData();
    const values = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
    const amount = (values.amount ?? '').trim().replace(',', '.');
    const acceptCard = f.get('acceptCard') === 'on', acceptCrypto = f.get('acceptCrypto') === 'on';
    if (!acceptCard && !acceptCrypto) return fail(400, { message: 'Choose at least one way to pay.', values });
    try {
      const m = await currentCustomer(locals.user, cookies);
      if (!m) return fail(400, { message: 'Open your Diraco account first.', values });
      const days = Number(values.expiresInDays);
      const link = await bank.createLink(locals.user, m.reference, {
        accountId: values.accountId ?? '',
        title: (values.title ?? '').trim(),
        description: (values.description ?? '').trim() || undefined,
        amount: amount || undefined,
        reusable: values.kind === 'qr',
        acceptCard,
        acceptCrypto,
        expiresInDays: days > 0 ? days : undefined
      });
      return { created: link.code };
    } catch (e) {
      if (e instanceof BankError) return fail(e.status >= 500 ? 503 : 400, { message: e.message, fields: e.fields, values });
      throw e;
    }
  },
  cancel: async ({ request, locals, cookies }) => {
    if (!locals.user) return fail(401, { message: 'Sign in first.' });
    const f = await request.formData();
    try {
      const m = await currentCustomer(locals.user, cookies);
      if (!m) return fail(400, { message: 'Open your Diraco account first.' });
      const link = await bank.cancelLink(locals.user, m.reference, String(f.get('id') ?? ''));
      return { cancelled: link.title };
    } catch (e) {
      if (e instanceof BankError) return fail(e.status >= 500 ? 503 : 400, { message: e.message });
      throw e;
    }
  }
};
