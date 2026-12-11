import type { PageServerLoad } from './$types';
import { apiFor, guard } from '$lib/server/load';
import type { Customer, Page } from '$lib/types';

const STATUSES = ['pending', 'active', 'restricted', 'closed'];

export const load: PageServerLoad = async (event) => {
  const search = (event.url.searchParams.get('search') ?? '').slice(0, 100);
  const status = event.url.searchParams.get('status') ?? '';
  const page = Math.max(1, Number(event.url.searchParams.get('page')) || 1);
  const q = new URLSearchParams({ page: String(page), pageSize: '25' });
  if (search) q.set('search', search);
  if (STATUSES.includes(status)) q.set('status', status);
  const customers = await guard(event, apiFor(event).get<Page<Customer>>(`/api/v1/banking/ops/customers?${q}`));
  return { customers, search, status: q.get('status') ?? '', statuses: STATUSES };
};
