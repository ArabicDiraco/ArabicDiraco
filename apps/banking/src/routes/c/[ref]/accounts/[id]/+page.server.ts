import type { PageServerLoad } from './$types';
import { apiFor, guard } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Statement } from '$lib/types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const load: PageServerLoad = async (event) => {
  const from = event.url.searchParams.get('from') ?? '';
  const to = event.url.searchParams.get('to') ?? '';
  const q = new URLSearchParams();
  if (DAY.test(from)) q.set('from', from);
  if (DAY.test(to)) q.set('to', to);
  const statement = await guard(
    event,
    apiFor(event).get<Statement>(`/api/v1/banking/customers/${enc(event.params.ref)}/accounts/${enc(event.params.id)}/statement?${q}`)
  );
  return { statement, query: q.toString() };
};
