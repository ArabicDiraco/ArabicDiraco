import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Account, Overview } from '$lib/types';

export const load: PageServerLoad = async (event) => {
  const overview = await guard(event, apiFor(event).get<Overview>(`/api/v1/banking/customers/${enc(event.params.ref)}/overview`));
  return { overview };
};

export const actions: Actions = {
  open: async (event) => {
    const form = await event.request.formData();
    const r = await act(() =>
      apiFor(event).post<Account>(`/api/v1/banking/customers/${enc(event.params.ref)}/accounts`, {
        currency: str(form, 'currency'),
        name: str(form, 'name') || undefined
      })
    );
    if (!r.ok) return r.failure;
    return { ok: true };
  }
};
