import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { translate } from '$lib/i18n';
import { loadCmsPage } from '$lib/server/cms';
import { readRequest, sendRequest } from '$lib/server/requests';

/** The page from Admin when there is one; the form is always there. */
export const load: PageServerLoad = async ({ fetch, locals }) => ({ cms: await loadCmsPage(fetch, 'contact', locals.lang) });

export const actions: Actions = {
  default: async (event) => {
    const { locals, request } = event;
    const values = readRequest(Object.fromEntries(await request.formData()));
    const problem = (status: number, key: string) => fail(status, { error: translate(locals.lang, key), values });
    if (!values.message) return problem(400, 'Write a message first.');
    const sent = await sendRequest(event, values, { title: 'Contact' });
    if (sent.error !== undefined) return problem(sent.status, sent.error);
    return { sent: true };
  }
};
