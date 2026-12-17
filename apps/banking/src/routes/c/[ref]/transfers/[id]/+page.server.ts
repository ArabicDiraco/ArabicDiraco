import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Transfer } from '$lib/types';

const path = (ref: string, id: string) => `/api/v1/banking/customers/${enc(ref)}/transfers/${enc(id)}`;

export const load: PageServerLoad = async (event) => {
  const transfer = await guard(event, apiFor(event).get<Transfer>(path(event.params.ref, event.params.id)));
  return { transfer, created: event.url.searchParams.has('created') };
};

async function decide(event: Parameters<Actions[string]>[0], what: 'approve' | 'reject' | 'cancel') {
  const form = await event.request.formData();
  const r = await act(() => apiFor(event).post<Transfer>(`${path(event.params.ref, event.params.id)}/${what}`, what === 'cancel' ? {} : { note: str(form, 'note') || undefined }));
  if (!r.ok) return r.failure;
  return { ok: true };
}

export const actions: Actions = {
  approve: (e) => decide(e, 'approve'),
  reject: (e) => decide(e, 'reject'),
  cancel: (e) => decide(e, 'cancel')
};
