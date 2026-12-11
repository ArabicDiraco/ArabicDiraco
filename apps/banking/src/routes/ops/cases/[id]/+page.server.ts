import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Case } from '$lib/types';

const base = (id: string) => `/api/v1/banking/ops/cases/${enc(id)}`;

export const load: PageServerLoad = async (event) => ({
  kase: await guard(event, apiFor(event).get<Case>(base(event.params.id)))
});

export const actions: Actions = {
  update: async (event) => {
    const form = await event.request.formData();
    const status = str(form, 'status');
    const r = await act(() =>
      apiFor(event).patch(base(event.params.id), {
        status: status || undefined,
        assignToMe: form.get('assign') === '1' ? true : undefined,
        note: str(form, 'note') || undefined
      })
    );
    if (!r.ok) return r.failure;
    return { ok: true };
  },
  decide: async (event) => {
    const form = await event.request.formData();
    const r = await act(() => apiFor(event).post(`${base(event.params.id)}/decide`, { outcome: str(form, 'outcome'), note: str(form, 'note') }));
    if (!r.ok) return r.failure;
    return { ok: true };
  }
};
