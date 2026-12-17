import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Account, Card, CardAuthorization } from '$lib/types';

const base = (ref: string) => `/api/v1/banking/customers/${enc(ref)}/cards`;
const CHANGES = ['freeze', 'unfreeze', 'activate', 'cancel'];

export const load: PageServerLoad = async (event) => {
  const api = apiFor(event);
  const [cards, accounts] = await guard(
    event,
    Promise.all([api.get<Card[]>(base(event.params.ref)), api.get<Account[]>(`/api/v1/banking/customers/${enc(event.params.ref)}/accounts`)])
  );
  return { cards, accounts: accounts.filter((a) => a.status === 'active'), key: crypto.randomUUID() };
};

export const actions: Actions = {
  request: async (event) => {
    const form = await event.request.formData();
    const r = await act(() => apiFor(event).post<Card>(base(event.params.ref), { accountId: str(form, 'accountId'), form: str(form, 'form') }));
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  change: async (event) => {
    const form = await event.request.formData();
    const change = str(form, 'change');
    if (!CHANGES.includes(change)) return { ok: false };
    const r = await act(() => apiFor(event).post<Card>(`${base(event.params.ref)}/${enc(str(form, 'id'))}/${change}`));
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  limits: async (event) => {
    const form = await event.request.formData();
    const r = await act(() =>
      apiFor(event).patch<Card>(`${base(event.params.ref)}/${enc(str(form, 'id'))}`, {
        dailyLimit: str(form, 'dailyLimit'),
        monthlyLimit: str(form, 'monthlyLimit'),
        onlinePayments: form.get('onlinePayments') === 'on',
        contactless: form.get('contactless') === 'on'
      })
    );
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  simulate: async (event) => {
    const form = await event.request.formData();
    const key = str(form, 'key');
    const r = await act(
      () =>
        apiFor(event).post<CardAuthorization>(
          `${base(event.params.ref)}/${enc(str(form, 'id'))}/simulate-payment`,
          { amount: str(form, 'amount'), merchant: str(form, 'merchant') || undefined, idempotencyKey: key },
          { 'idempotency-key': key }
        ),
      { key: crypto.randomUUID() }
    );
    if (!r.ok) return r.failure;
    return { ok: true, authorization: r.result, key: crypto.randomUUID() };
  }
};
