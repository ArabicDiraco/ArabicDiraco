import { fail, type Cookies } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { bank, BankError, currentCustomer } from '$lib/server/bank';
import type { BankCard } from '$lib/bank';
import { designFrom } from '$lib/card';
import type { PayUser } from '$lib/server/authFlow';

export const load: PageServerLoad = async ({ parent, locals, depends, url }) => {
  depends('bank:cards');
  const { overview } = await parent();
  /** `?design=` orders a card with the look someone just made, `?card=` shows that card. */
  const design = designFrom(url.searchParams.get('design'));
  const shown = url.searchParams.get('card');
  if (!locals.user || overview?.customer.status !== 'active') return { cards: [] as BankCard[], design, shown };
  return { cards: await bank.cards(locals.user, overview.customer.reference).catch(() => [] as BankCard[]), design, shown };
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

async function run<T>(user: PayUser | null, cookies: Cookies, step: (ref: string, u: PayUser) => Promise<T>) {
  if (!user) return fail(401, { message: 'Sign in first.' });
  try {
    const m = await currentCustomer(user, cookies);
    if (!m) return fail(400, { message: 'Open your Diraco account first.' });
    return await step(m.reference, user);
  } catch (e) {
    if (e instanceof BankError) {
      const field = Object.values(e.fields)[0];
      return fail(e.status >= 500 ? 503 : 400, { message: field ?? e.message });
    }
    throw e;
  }
}

const ACTIONS = ['freeze', 'unfreeze', 'activate', 'cancel'] as const;

export const actions: Actions = {
  /** Orders a card on a money account: a virtual one works at once, a physical one after activation. */
  order: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const form = text(f, 'form') === 'physical' ? 'physical' : 'virtual';
    return run(locals.user, cookies, async (ref, u) => {
      const card = await bank.orderCard(u, ref, text(f, 'accountId'), form, designFrom(text(f, 'design')));
      return { card: card.id, done: form === 'virtual' ? `Your virtual card •••• ${card.last4} is ready to use.` : `Your card •••• ${card.last4} is ordered. Activate it when it arrives.` };
    });
  },

  /** Freeze, unfreeze, activate or cancel a card. */
  change: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const action = text(f, 'action') as (typeof ACTIONS)[number];
    if (!ACTIONS.includes(action)) return fail(400, { message: 'Unknown card action.' });
    return run(locals.user, cookies, async (ref, u) => {
      const card = await bank.cardAction(u, ref, text(f, 'id'), action);
      const said = { freeze: 'is frozen', unfreeze: 'works again', activate: 'is active', cancel: 'is cancelled' }[action];
      return { done: `Card •••• ${card.last4} ${said}.` };
    });
  },

  /** Sandbox: a test card payment at a shop, to see a payment authorised or declined. */
  test: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const amount = text(f, 'amount').replace(/\s/g, '').replace(',', '.');
    const merchant = text(f, 'merchant') || 'Test shop';
    return run(locals.user, cookies, async (ref, u) => {
      const r = await bank.testCardPayment(u, ref, text(f, 'id'), amount, merchant);
      return r.status === 'declined' || r.declineReason
        ? { declined: `Declined: ${r.declineReason ?? 'the payment was refused.'}` }
        : { done: `${merchant} was paid ${r.amount} ${r.currency}. It shows as reserved until the shop collects it.` };
    });
  }
};
