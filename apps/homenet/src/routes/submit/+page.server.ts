import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { localizeHref, translate } from '$lib/i18n';
import { createProperty } from '$lib/server/homenetStore';
import { choosableAgents, parseListingForm } from '$lib/server/listingForm';
import { localizeAgent } from '$lib/server/localize';
import { optionalProfile, requireProfile } from '$lib/server/session';

export const load: PageServerLoad = async ({ locals }) => {
  const [profile, agents] = await Promise.all([optionalProfile(locals), choosableAgents()]);
  return { profile, agents: profile ? agents.map((a) => localizeAgent(a, locals.lang)) : [] };
};

export const actions: Actions = {
  create: async ({ locals, request }) => {
    const profile = await requireProfile(locals);
    const parsed = await parseListingForm(await request.formData(), profile);
    if (!parsed.ok) return fail(400, { error: translate(locals.lang, parsed.error) });
    const created = await createProperty({ ...parsed.input, ownerId: profile.id });
    redirect(303, localizeHref(locals.lang, `/properties/${created.slug}`));
  }
};
