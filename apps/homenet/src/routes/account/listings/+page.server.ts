import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { translate } from '$lib/i18n';
import { listAdvisedFor, listProperties } from '$lib/server/homenetStore';
import { saveAdvisedPermit } from '$lib/server/listingForm';
import { requireProfile } from '$lib/server/session';

export const load: PageServerLoad = async ({ locals }) => {
  const profile = await requireProfile(locals);
  const [listings, advised] = await Promise.all([
    listProperties({ ownerId: profile.id, includeAllStatuses: true }),
    profile.agent?.verified ? listAdvisedFor(profile.id) : []
  ]);
  return { listings, advised };
};

export const actions: Actions = {
  permit: async ({ locals, request }) => {
    const profile = await requireProfile(locals);
    const fd = await request.formData();
    const id = String(fd.get('id') ?? '');
    const problem = await saveAdvisedPermit(profile, id, fd);
    if (problem) return fail(problem.status, { id, error: translate(locals.lang, problem.error) });
    return { id, saved: true };
  }
};
