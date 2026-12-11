import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Customer, Member } from '$lib/types';

const base = (ref: string) => `/api/v1/banking/customers/${enc(ref)}`;

export const load: PageServerLoad = async (event) => ({
  members: await guard(event, apiFor(event).get<Member[]>(`${base(event.params.ref)}/members`))
});

export const actions: Actions = {
  add: async (event) => {
    const form = await event.request.formData();
    const values = { email: str(form, 'email'), role: str(form, 'role') };
    const r = await act(() => apiFor(event).post<Member>(`${base(event.params.ref)}/members`, values), { values });
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  role: async (event) => {
    const form = await event.request.formData();
    const r = await act(() => apiFor(event).patch<Member>(`${base(event.params.ref)}/members/${enc(str(form, 'id'))}`, { role: str(form, 'role') }));
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  remove: async (event) => {
    const form = await event.request.formData();
    const r = await act(() => apiFor(event).del(`${base(event.params.ref)}/members/${enc(str(form, 'id'))}`));
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  threshold: async (event) => {
    const form = await event.request.formData();
    const r = await act(() => apiFor(event).patch<Customer>(base(event.params.ref), { dualApprovalThreshold: str(form, 'threshold') }));
    if (!r.ok) return r.failure;
    return { ok: true };
  }
};
