import { redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { act, apiFor, opt, str } from '$lib/server/load';
import type { Customer } from '$lib/types';

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const input = {
      type: str(form, 'type'),
      displayName: opt(form, 'displayName'),
      legalName: opt(form, 'legalName'),
      phone: opt(form, 'phone'),
      countryCode: opt(form, 'countryCode')?.toUpperCase(),
      dateOfBirth: opt(form, 'dateOfBirth'),
      registrationNumber: opt(form, 'registrationNumber'),
      currency: opt(form, 'currency')
    };
    const r = await act(() => apiFor(event).post<Customer>('/api/v1/banking/customers', input), { values: input });
    if (!r.ok) return r.failure;
    redirect(303, `/c/${r.result.reference}`);
  }
};
