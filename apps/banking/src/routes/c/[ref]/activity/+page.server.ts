import type { PageServerLoad } from './$types';
import { apiFor, guard } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Account, Activity, Page } from '$lib/types';

export const load: PageServerLoad = async (event) => {
  const api = apiFor(event);
  const ref = enc(event.params.ref);
  const q = new URLSearchParams({ pageSize: '25' });
  const page = Math.max(1, Number(event.url.searchParams.get('page')) || 1);
  q.set('page', String(page));
  const accountId = event.url.searchParams.get('account');
  if (accountId && /^[0-9a-f-]{36}$/i.test(accountId)) q.set('accountId', accountId);
  const [activity, accounts] = await guard(
    event,
    Promise.all([api.get<Page<Activity>>(`/api/v1/banking/customers/${ref}/activity?${q}`), api.get<Account[]>(`/api/v1/banking/customers/${ref}/accounts`)])
  );
  return { activity, accounts, accountId: q.get('accountId') ?? '' };
};
