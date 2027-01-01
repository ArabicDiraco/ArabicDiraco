import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { listProperties } from '$lib/server/homenetStore';
import { translate } from '$lib/i18n';
import { localizeProperty } from '$lib/server/localize';
import { readRequest, sendRequest } from '$lib/server/requests';

export const load: PageServerLoad = async ({ url, locals }) => {
  const initialPrice = Number(url.searchParams.get('price') || 0);
  const forSale = await listProperties({ purpose: 'buy', status: 'active' });
  return {
    forSale: forSale.map((p) => localizeProperty(p, locals.lang)),
    initialPrice: Number.isFinite(initialPrice) && initialPrice > 0 ? initialPrice : 3500000
  };
};

const RESIDENCY = ['UAE National', 'UAE Resident', 'Non-Resident'];

export const actions: Actions = {
  apply: async (event) => {
    const { request, locals } = event;
    const fd = Object.fromEntries(await request.formData());
    const values = readRequest(fd);
    const notes = String(fd.notes ?? '').trim().slice(0, 1500);
    const number = (name: string) => Math.round(Math.max(0, Number(fd[name]) || 0)).toLocaleString('en-US');
    const residency = RESIDENCY.find((r) => r === fd.residency) ?? 'UAE Resident';
    const message = [
      `Mortgage request (${residency})`,
      `Home: AED ${number('propertyPrice')} · Down payment: ${number('downPaymentPct')}% · Term: ${number('years')} years`,
      notes
    ]
      .filter(Boolean)
      .join('\n');

    const sent = await sendRequest(event, { ...values, message }, { title: `Mortgage request (AED ${number('propertyPrice')})` });
    if (sent.error !== undefined) {
      return fail(sent.status, { error: translate(locals.lang, sent.error), values: { ...values, notes } });
    }
    return { sent: true };
  }
};
