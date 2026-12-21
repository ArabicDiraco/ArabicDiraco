import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { bank, BankError, CUSTOMER_COOKIE } from '$lib/server/bank';
import { secureCookies } from '$lib/server/centralAuth';
import { MONEY } from '$lib/bank';

export const actions: Actions = {
  /** Opens a business account for the payer (they become its owner). It starts pending until the business check (KYB) is decided. */
  default: async ({ request, locals, cookies }) => {
    if (!locals.user) return fail(401, { message: 'Sign in first.', values: {}, fields: {} as Record<string, string> });
    const f = await request.formData();
    const values = {
      legalName: String(f.get('legalName') ?? '').trim(),
      displayName: String(f.get('displayName') ?? '').trim(),
      registrationNumber: String(f.get('registrationNumber') ?? '').trim(),
      countryCode: String(f.get('countryCode') ?? 'AE').trim().toUpperCase(),
      currency: String(f.get('currency') ?? 'AED'),
      phone: String(f.get('phone') ?? '').trim()
    };
    if (!(MONEY as readonly string[]).includes(values.currency)) values.currency = 'AED';
    let reference: string;
    try {
      const customer = await bank.registerBusiness(locals.user, { ...values, displayName: values.displayName || values.legalName, phone: values.phone || undefined });
      reference = customer.reference;
    } catch (e) {
      if (e instanceof BankError) return fail(e.status === 400 ? 400 : 503, { values, message: e.message, fields: e.fields });
      throw e;
    }
    cookies.set(CUSTOMER_COOKIE, reference, { path: '/', httpOnly: true, sameSite: 'lax', secure: secureCookies(), maxAge: 60 * 60 * 24 * 365 });
    redirect(303, '/dashboard');
  }
};
