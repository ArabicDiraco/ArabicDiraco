import { fail, type Cookies } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { bank, BankError, currentCustomer } from '$lib/server/bank';
import type { BankBeneficiary } from '$lib/bank';
import type { PayUser } from '$lib/server/authFlow';

export const load: PageServerLoad = async ({ parent, locals }) => {
  const { overview } = await parent();
  if (!locals.user || overview?.customer.status !== 'active') return { beneficiaries: [] as BankBeneficiary[] };
  try {
    return { beneficiaries: await bank.beneficiaries(locals.user, overview.customer.reference) };
  } catch {
    return { beneficiaries: [] as BankBeneficiary[] };
  }
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const amountOf = (f: FormData) => text(f, 'amount').replace(/\s/g, '').replace(',', '.');

/** Runs one banking step for the signed-in payer and turns backend errors into form errors. */
async function run<T>(user: PayUser | null, cookies: Cookies, tab: string, values: Record<string, string>, step: (ref: string, u: PayUser) => Promise<T>) {
  if (!user) return fail(401, { tab, message: 'Sign in first.', fields: {} as Record<string, string>, values });
  try {
    const m = await currentCustomer(user, cookies);
    if (!m) return fail(400, { tab, message: 'Open your Diraco account first.', fields: {} as Record<string, string>, values });
    return await step(m.reference, user);
  } catch (e) {
    if (e instanceof BankError) {
      return fail(e.status >= 500 ? 503 : 400, { tab, message: e.message, fields: e.fields, values });
    }
    throw e;
  }
}

export const actions: Actions = {
  /** To another Diraco account, in the same currency. */
  diraco: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const values = { from: text(f, 'from'), to: text(f, 'to').toUpperCase(), amount: amountOf(f), description: text(f, 'description') };
    return run(locals.user, cookies, 'diraco', values, async (ref, u) => ({
      tab: 'diraco',
      transfer: await bank.transfer(u, ref, { type: 'internal', fromAccountId: values.from, toAccountNumber: values.to, amount: values.amount, description: values.description || undefined }, text(f, 'key'))
    }));
  },

  /** To a bank account outside Diraco, through a saved beneficiary. */
  bank: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const values = { from: text(f, 'from'), beneficiary: text(f, 'beneficiary'), amount: amountOf(f), description: text(f, 'description') };
    return run(locals.user, cookies, 'bank', values, async (ref, u) => ({
      tab: 'bank',
      transfer: await bank.transfer(u, ref, { type: 'external', fromAccountId: values.from, beneficiaryId: values.beneficiary, amount: values.amount, description: values.description || undefined }, text(f, 'key'))
    }));
  },

  /** Saves a bank beneficiary (IBAN). */
  beneficiary: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const values = { name: text(f, 'name'), iban: text(f, 'iban'), bic: text(f, 'bic'), bankName: text(f, 'bankName'), currency: text(f, 'currency') || 'AED' };
    return run(locals.user, cookies, 'bank', values, async (ref, u) => {
      const b = await bank.addBeneficiary(u, ref, { type: 'external', ...values });
      return { tab: 'bank', saved: b.name, savedId: b.id };
    });
  },

  /** Crypto to an outside wallet address. */
  crypto: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const values = { from: text(f, 'from'), address: text(f, 'address'), network: text(f, 'network'), amount: amountOf(f) };
    return run(locals.user, cookies, 'crypto', values, async (ref, u) => ({
      tab: 'crypto',
      transfer: await bank.transfer(u, ref, { type: 'crypto', fromAccountId: values.from, toAddress: values.address, network: values.network || undefined, amount: values.amount }, text(f, 'key'))
    }));
  },

  /** Exchange, step 1: a price that holds for a short time. */
  quote: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const values = { from: text(f, 'from'), to: text(f, 'to'), amount: amountOf(f) };
    return run(locals.user, cookies, 'exchange', values, async (ref, u) => {
      const accounts = await bank.accounts(u, ref);
      const from = accounts.find((a) => a.id === values.from);
      const to = accounts.find((a) => a.id === values.to);
      if (!from || !to) return fail(400, { tab: 'exchange', message: 'Choose both accounts.', fields: {} as Record<string, string>, values });
      if (from.currency === to.currency) return fail(400, { tab: 'exchange', message: 'Choose two different currencies.', fields: {} as Record<string, string>, values });
      return { tab: 'exchange', quote: await bank.quote(u, ref, from.currency, to.currency, values.amount), values };
    });
  },

  /** Exchange, step 2: carries out the quote between two of the payer's own accounts. */
  exchange: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const values = { from: text(f, 'from'), to: text(f, 'to'), amount: amountOf(f), quote: text(f, 'quote') };
    return run(locals.user, cookies, 'exchange', values, async (ref, u) => {
      const to = (await bank.accounts(u, ref)).find((a) => a.id === values.to);
      if (!to) return fail(400, { tab: 'exchange', message: 'Choose the account to receive the money.', fields: {} as Record<string, string>, values });
      return {
        tab: 'exchange',
        transfer: await bank.transfer(u, ref, { type: 'fx', fromAccountId: values.from, toAccountNumber: to.number, amount: values.amount, quoteId: values.quote }, text(f, 'key'))
      };
    });
  }
};
