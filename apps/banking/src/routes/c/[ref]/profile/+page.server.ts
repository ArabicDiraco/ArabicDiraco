import type { Actions } from './$types';
import { act, apiFor, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Customer } from '$lib/types';

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const r = await act(() =>
      apiFor(event).patch<Customer>(`/api/v1/banking/customers/${enc(event.params.ref)}`, {
        displayName: str(form, 'displayName') || undefined,
        phone: str(form, 'phone')
      })
    );
    if (!r.ok) return r.failure;
    return { ok: true };
  }
};
