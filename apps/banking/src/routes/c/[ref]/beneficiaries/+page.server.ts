import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, opt, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Beneficiary } from '$lib/types';

const base = (ref: string) => `/api/v1/banking/customers/${enc(ref)}/beneficiaries`;

export const load: PageServerLoad = async (event) => ({
  beneficiaries: await guard(event, apiFor(event).get<Beneficiary[]>(base(event.params.ref)))
});

export const actions: Actions = {
  add: async (event) => {
    const form = await event.request.formData();
    const input = {
      name: str(form, 'name'),
      type: str(form, 'type'),
      accountNumber: opt(form, 'accountNumber')?.replace(/\s+/g, '').toUpperCase(),
      iban: opt(form, 'iban')?.replace(/\s+/g, '').toUpperCase(),
      bic: opt(form, 'bic')?.toUpperCase(),
      bankName: opt(form, 'bankName'),
      countryCode: opt(form, 'countryCode')?.toUpperCase(),
      currency: opt(form, 'currency')
    };
    const r = await act(() => apiFor(event).post<Beneficiary>(base(event.params.ref), input), { values: input });
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  remove: async (event) => {
    const form = await event.request.formData();
    const r = await act(() => apiFor(event).del(`${base(event.params.ref)}/${enc(str(form, 'id'))}`));
    if (!r.ok) return r.failure;
    return { ok: true };
  }
};
