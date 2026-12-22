import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createLead, listProperties } from '$lib/server/homenetStore';
import { translate } from '$lib/i18n';
import { localizeProperty } from '$lib/server/localize';

export const load: PageServerLoad = async ({ url, locals }) => {
  const initialPrice = Number(url.searchParams.get('price') || 0);
  const forSale = await listProperties({ purpose: 'buy', status: 'active' });
  return {
    forSale: forSale.map((p) => localizeProperty(p, locals.lang)),
    initialPrice: Number.isFinite(initialPrice) && initialPrice > 0 ? initialPrice : 3500000
  };
};

export const actions: Actions = {
  apply: async ({ request, locals }) => {
    const fd = await request.formData();
    const name = String(fd.get('name') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim();
    const phone = String(fd.get('phone') ?? '').trim();
    const propertyPrice = String(fd.get('propertyPrice') ?? '').trim();
    const downPaymentPct = String(fd.get('downPaymentPct') ?? '').trim();
    const years = String(fd.get('years') ?? '').trim();
    const residency = String(fd.get('residency') ?? 'UAE Resident').trim();
    const notes = String(fd.get('notes') ?? '').trim();

    if (!name || !email || !email.includes('@')) {
      return fail(400, {
        error: translate(locals.lang, 'Please enter your full name and a valid email address.'),
        values: { name, email, phone, residency, notes }
      });
    }

    const summary = [
      `Dubai mortgage pre-approval request (${residency})`,
      `Budget: AED ${propertyPrice} · Down payment: ${downPaymentPct}% · Term: ${years} yrs`,
      notes ? `Notes: ${notes}` : ''
    ]
      .filter(Boolean)
      .join(' | ');

    const lead = await createLead({
      propertyId: null,
      propertyTitle: `Dubai Mortgage Calculation (AED ${propertyPrice})`,
      agentId: null,
      name,
      email,
      phone,
      preferredDate: null,
      message: summary
    });

    return { sent: true, leadId: lead.id };
  }
};
