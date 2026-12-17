import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Notification } from '$lib/types';

export const load: PageServerLoad = async (event) => ({
  notifications: await guard(event, apiFor(event).get<Notification[]>(`/api/v1/banking/customers/${enc(event.params.ref)}/notifications`))
});

export const actions: Actions = {
  read: async (event) => {
    const r = await act(() => apiFor(event).post(`/api/v1/banking/customers/${enc(event.params.ref)}/notifications/read`));
    if (!r.ok) return r.failure;
    return { ok: true };
  }
};
