import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, opt, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Account, Beneficiary, Quote, Transfer } from '$lib/types';

const TYPES = ['internal', 'external', 'fx'] as const;

export const load: PageServerLoad = async (event) => {
  const api = apiFor(event);
  const ref = enc(event.params.ref);
  const [accounts, beneficiaries] = await guard(
    event,
    Promise.all([
      api.get<Account[]>(`/api/v1/banking/customers/${ref}/accounts`),
      api.get<Beneficiary[]>(`/api/v1/banking/customers/${ref}/beneficiaries`)
    ])
  );
  const asked = event.url.searchParams.get('type');
  const type = (TYPES as readonly string[]).includes(asked ?? '') ? (asked as (typeof TYPES)[number]) : 'internal';
  // One key per form shown: a double click or a retried request returns the first transfer instead of paying twice.
  return { accounts: accounts.filter((a) => a.status === 'active'), beneficiaries, type, key: crypto.randomUUID() };
};

function transferInput(form: FormData, type: string) {
  return {
    type,
    fromAccountId: str(form, 'fromAccountId') || undefined,
    toAccountNumber: opt(form, 'toAccountNumber')?.replace(/\s+/g, '').toUpperCase(),
    beneficiaryId: opt(form, 'beneficiaryId'),
    amount: str(form, 'amount'),
    quoteId: opt(form, 'quoteId'),
    description: opt(form, 'description'),
    idempotencyKey: str(form, 'key')
  };
}

async function create(event: Parameters<Actions[string]>[0], type: string) {
  const form = await event.request.formData();
  const input = transferInput(form, type);
  const r = await act(
    () => apiFor(event).post<Transfer>(`/api/v1/banking/customers/${enc(event.params.ref)}/transfers`, input, { 'idempotency-key': input.idempotencyKey }),
    // A fresh key: the failed request created nothing, and the person may change what they send.
    { values: input, key: crypto.randomUUID(), type }
  );
  if (!r.ok) return r.failure;
  redirect(303, `/c/${event.params.ref}/transfers/${r.result.id}?created=1`);
}

export const actions: Actions = {
  internal: (event) => create(event, 'internal'),
  external: (event) => create(event, 'external'),
  fx: (event) => create(event, 'fx'),
  quote: async (event) => {
    const form = await event.request.formData();
    const fromId = str(form, 'fromAccountId');
    const toNumber = str(form, 'toAccountNumber');
    const accounts = await apiFor(event).get<Account[]>(`/api/v1/banking/customers/${enc(event.params.ref)}/accounts`);
    const from = accounts.find((a) => a.id === fromId);
    const to = accounts.find((a) => a.number === toNumber);
    const values = { fromAccountId: fromId, toAccountNumber: toNumber, amount: str(form, 'amount') };
    const r = await act(
      () =>
        apiFor(event).post<Quote>(`/api/v1/banking/customers/${enc(event.params.ref)}/quotes`, {
          sellCurrency: from?.currency,
          buyCurrency: to?.currency,
          sellAmount: values.amount
        }),
      { values, type: 'fx' }
    );
    if (!r.ok) return r.failure;
    return { quote: r.result, values, type: 'fx', key: str(form, 'key') };
  }
};
