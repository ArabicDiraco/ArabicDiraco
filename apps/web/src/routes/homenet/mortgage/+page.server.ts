import type { Actions, PageServerLoad } from './$types';
import { createLead, listProperties } from '$lib/server/homenetStore';
import { takeMessage } from '$lib/server/inbox';

export const load: PageServerLoad = async ({ url }) => {
  const initialPrice = Number(url.searchParams.get('price') || 0);
  return {
    forSale: await listProperties({ purpose: 'buy', status: 'active' }),
    initialPrice: Number.isFinite(initialPrice) && initialPrice > 0 ? initialPrice : 1_500_000
  };
};

export const actions: Actions = {
  ask: (event) =>
    takeMessage(event, 'homenet-mortgage', {
      details: ['propertyPrice', 'downPaymentPct', 'years', 'residency'],
      keep: async ({ details, message, ...person }) => {
        const lead = await createLead({
          ...person,
          propertyTitle: `Mortgage question (AED ${details.propertyPrice})`,
          message: `${details.residency}, AED ${details.propertyPrice}, ${details.downPaymentPct}% down, ${details.years} years\n${message}`
        });
        return lead?.id ?? null;
      }
    })
};
