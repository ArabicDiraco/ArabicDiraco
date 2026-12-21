import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { bank, BankError, currentCustomer } from '$lib/server/bank';
import { ASSETS, ASSET_NAMES, isCrypto } from '$lib/bank';

export const actions: Actions = {
  /** Opens an account in a currency, or a crypto wallet (USDC, BTC, ETH). */
  open: async ({ request, locals, cookies }) => {
    if (!locals.user) return fail(401, { message: 'Sign in first.' });
    const f = await request.formData();
    const currency = String(f.get('currency') ?? '');
    if (!(ASSETS as readonly string[]).includes(currency)) return fail(400, { message: 'Choose a currency or crypto asset.' });
    const name = String(f.get('name') ?? '').trim() || `${ASSET_NAMES[currency]} ${isCrypto(currency) ? 'wallet' : 'account'}`;
    try {
      const m = await currentCustomer(locals.user, cookies);
      if (!m) return fail(400, { message: 'Open your Diraco account first.' });
      const account = await bank.openAccount(locals.user, m.reference, currency, name.slice(0, 80));
      return { opened: account.number, currency };
    } catch (e) {
      if (e instanceof BankError) return fail(e.status === 400 ? 400 : 503, { message: e.fields.currency ?? e.fields.name ?? e.message });
      throw e;
    }
  }
};
