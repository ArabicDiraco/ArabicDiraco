import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, str } from '$lib/server/load';
import type { Account, Activity, Page, Reconciliation } from '$lib/types';

export const load: PageServerLoad = async (event) => {
  const api = apiFor(event);
  const account = (event.url.searchParams.get('account') ?? '').slice(0, 40);
  const page = Math.max(1, Number(event.url.searchParams.get('page')) || 1);
  const q = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (account) q.set('account', account);
  const [systemAccounts, postings] = await guard(
    event,
    Promise.all([api.get<Account[]>('/api/v1/banking/ops/ledger/system-accounts'), api.get<Page<Activity>>(`/api/v1/banking/ops/ledger/postings?${q}`)])
  );
  return { systemAccounts, postings, account, key: crypto.randomUUID() };
};

export const actions: Actions = {
  reconcile: async (event) => {
    const r = await act(() => apiFor(event).post<Reconciliation>('/api/v1/banking/ops/ledger/reconcile'));
    if (!r.ok) return r.failure;
    return { reconciliation: r.result };
  },
  fund: async (event) => {
    const form = await event.request.formData();
    const key = str(form, 'key');
    const values = { accountNumber: str(form, 'accountNumber').replace(/\s+/g, '').toUpperCase(), amount: str(form, 'amount'), description: str(form, 'description') || undefined };
    const r = await act(() => apiFor(event).post('/api/v1/banking/ops/sandbox/fund', { ...values, idempotencyKey: key }, { 'idempotency-key': key }), {
      values,
      key: crypto.randomUUID()
    });
    if (!r.ok) return r.failure;
    return { ok: true, key: crypto.randomUUID() };
  }
};
