import type { Actions, PageServerLoad } from './$types';
import { act, apiFor, guard, str } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Page, Transfer } from '$lib/types';

const STATUSES = ['pending_approval', 'compliance_review', 'processing', 'completed', 'rejected', 'failed', 'returned', 'cancelled'];

export const load: PageServerLoad = async (event) => {
  const status = event.url.searchParams.get('status') ?? '';
  const page = Math.max(1, Number(event.url.searchParams.get('page')) || 1);
  const q = new URLSearchParams({ page: String(page), pageSize: '25' });
  if (STATUSES.includes(status)) q.set('status', status);
  const transfers = await guard(event, apiFor(event).get<Page<Transfer>>(`/api/v1/banking/ops/transfers?${q}`));
  return { transfers, status: q.get('status') ?? '', statuses: STATUSES };
};

export const actions: Actions = {
  rail: async (event) => {
    const form = await event.request.formData();
    const r = await act(() =>
      apiFor(event).post(`/api/v1/banking/ops/transfers/${enc(str(form, 'id'))}/rail-outcome`, {
        outcome: str(form, 'outcome'),
        reason: str(form, 'reason') || undefined
      })
    );
    if (!r.ok) return r.failure;
    return { ok: true };
  }
};
