import type { PageServerLoad } from './$types';
import { apiFor, guard } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Page, Transfer } from '$lib/types';

const STATUSES = ['pending_approval', 'compliance_review', 'processing', 'completed', 'rejected', 'failed', 'returned', 'cancelled'];

export const load: PageServerLoad = async (event) => {
  const status = event.url.searchParams.get('status') ?? '';
  const page = Math.max(1, Number(event.url.searchParams.get('page')) || 1);
  const q = new URLSearchParams({ page: String(page), pageSize: '25' });
  if (STATUSES.includes(status)) q.set('status', status);
  const transfers = await guard(event, apiFor(event).get<Page<Transfer>>(`/api/v1/banking/customers/${enc(event.params.ref)}/transfers?${q}`));
  return { transfers, status: q.get('status') ?? '', statuses: STATUSES };
};
