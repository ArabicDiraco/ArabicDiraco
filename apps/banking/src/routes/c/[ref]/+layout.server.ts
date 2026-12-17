import type { LayoutServerLoad } from './$types';
import { apiFor, guard } from '$lib/server/load';
import { enc } from '$lib/server/api';
import type { Customer } from '$lib/types';

export const load: LayoutServerLoad = async (event) => {
  const customer = await guard(event, apiFor(event).get<Customer>(`/api/v1/banking/customers/${enc(event.params.ref)}`));
  return { customer };
};
