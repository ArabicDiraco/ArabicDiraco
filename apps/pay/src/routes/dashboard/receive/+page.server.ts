import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { bank, BankError, currentCustomer } from '$lib/server/bank';
import type { BankReceive } from '$lib/bank';

/** How to receive on the chosen account: its account number, or its crypto addresses per network. */
export const load: PageServerLoad = async ({ parent, locals, url }) => {
  const { overview } = await parent();
  if (!locals.user || overview?.customer.status !== 'active') return { receive: null as BankReceive | null, accountId: null };
  const accounts = overview.accounts;
  const accountId = accounts.find((a) => a.id === url.searchParams.get('account'))?.id ?? accounts[0]?.id ?? null;
  if (!accountId) return { receive: null, accountId: null };
  try {
    return { receive: await bank.receive(locals.user, overview.customer.reference, accountId), accountId };
  } catch {
    return { receive: null, accountId };
  }
};

export const actions: Actions = {
  /** Sandbox: a test deposit arrives on a crypto wallet, as if it came in on the network. */
  deposit: async ({ request, locals, cookies }) => {
    if (!locals.user) return fail(401, { message: 'Sign in first.' });
    const f = await request.formData();
    const accountId = String(f.get('accountId') ?? '');
    const amount = String(f.get('amount') ?? '').trim().replace(',', '.');
    const network = String(f.get('network') ?? '');
    try {
      const m = await currentCustomer(locals.user, cookies);
      if (!m) return fail(400, { message: 'Open your Diraco account first.' });
      const posted = await bank.testDeposit(locals.user, m.reference, accountId, amount, network);
      return { deposited: `${posted.amount} ${posted.currency}`, amount };
    } catch (e) {
      if (e instanceof BankError) return fail(e.status === 400 ? 400 : 503, { message: e.fields.amount ?? e.fields.network ?? e.message, amount });
      throw e;
    }
  }
};
