import type { PageServerLoad } from './$types';
import { apiFor, guard } from '$lib/server/load';
import type { Case, Page } from '$lib/types';

const STATUSES = ['open', 'in_review', 'escalated', 'closed'];
const TYPES = ['kyc', 'kyb', 'screening', 'monitoring', 'sar_review'];

export const load: PageServerLoad = async (event) => {
  const status = event.url.searchParams.get('status') ?? '';
  const type = event.url.searchParams.get('type') ?? '';
  const page = Math.max(1, Number(event.url.searchParams.get('page')) || 1);
  const q = new URLSearchParams({ page: String(page), pageSize: '25' });
  if (STATUSES.includes(status)) q.set('status', status);
  if (TYPES.includes(type)) q.set('type', type);
  const cases = await guard(event, apiFor(event).get<Page<Case>>(`/api/v1/banking/ops/cases?${q}`));
  return { cases, status: q.get('status') ?? '', type: q.get('type') ?? '', statuses: STATUSES, types: TYPES };
};
