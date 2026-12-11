import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, opt, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { OpsCustomer } from '$lib/types';

const base = (ref: string) => `/api/v1/banking/ops/customers/${enc(ref)}`;

export const load: PageServerLoad = async (event) => ({
  detail: await guard(event, apiFor(event).get<OpsCustomer>(base(event.params.ref)))
});

export const actions: Actions = {
  status: async (event) => {
    const form = await event.request.formData();
    const r = await act(() =>
      apiFor(event).post(`${base(event.params.ref)}/status`, {
        status: opt(form, 'status'),
        riskRating: opt(form, 'riskRating'),
        reason: str(form, 'reason')
      })
    );
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  rescreen: async (event) => {
    const r = await act(() => apiFor(event).post(`${base(event.params.ref)}/rescreen`));
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  account: async (event) => {
    const form = await event.request.formData();
    const r = await act(() =>
      apiFor(event).post(`/api/v1/banking/ops/accounts/${enc(str(form, 'id'))}/status`, { status: str(form, 'status'), reason: str(form, 'reason') })
    );
    if (!r.ok) return r.failure;
    return { ok: true };
  }
};
