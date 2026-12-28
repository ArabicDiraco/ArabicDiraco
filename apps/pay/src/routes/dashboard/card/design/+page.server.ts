import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { BankCard } from '$lib/bank';
import { designFrom } from '$lib/card';
import { bank, BankError, currentCustomer } from '$lib/server/bank';

/** `?card=` gives a virtual card another look. Without it the design is for a card still to be ordered. */
export const load: PageServerLoad = async ({ parent, locals, url }) => {
  const { overview } = await parent();
  const design = designFrom(url.searchParams.get('design'));
  const id = url.searchParams.get('card');
  if (!id || !locals.user || overview?.customer.status !== 'active') return { card: null as BankCard | null, design };
  const cards = await bank.cards(locals.user, overview.customer.reference).catch(() => [] as BankCard[]);
  // A physical card is already printed.
  const card = cards.find((c) => c.id === id && c.form === 'virtual' && c.status !== 'cancelled');
  if (!card) redirect(303, '/dashboard/card');
  return { card: card as BankCard | null, design };
};

export const actions: Actions = {
  default: async ({ request, locals, cookies }) => {
    if (!locals.user) return fail(401, { message: 'Sign in first.' });
    const f = await request.formData();
    const id = String(f.get('id') ?? '');
    const design = designFrom(String(f.get('design') ?? ''));
    if (!design) return fail(400, { message: 'This design can’t be read. Please try again.' });
    try {
      const m = await currentCustomer(locals.user, cookies);
      if (!m) return fail(400, { message: 'Open your Diraco account first.' });
      await bank.cardDesign(locals.user, m.reference, id, design);
    } catch (e) {
      if (e instanceof BankError) return fail(e.status >= 500 ? 503 : 400, { message: Object.values(e.fields)[0] ?? e.message });
      throw e;
    }
    redirect(303, `/dashboard/card?card=${encodeURIComponent(id)}`);
  }
};
