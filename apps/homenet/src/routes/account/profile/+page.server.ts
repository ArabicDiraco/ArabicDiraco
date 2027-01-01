import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { localizeHref, translate } from '$lib/i18n';
import { deleteAccount } from '$lib/server/accountStore';
import { endAuthenticSession } from '$lib/server/authenticSession';
import { saveProfileForm } from '$lib/server/profileForm';
import { requireProfile } from '$lib/server/session';

export const actions: Actions = {
  save: async ({ locals, request }) => {
    const before = await requireProfile(locals);
    const error = await saveProfileForm(locals.user!, before, await request.formData());
    return error ? fail(400, { error: translate(locals.lang, error) }) : { saved: true };
  },
  delete: async ({ cookies, locals, request }) => {
    const profile = await requireProfile(locals);
    if ((await request.formData()).get('sure') !== 'yes') return fail(400, { error: translate(locals.lang, 'Tick the box first.') });
    await deleteAccount(locals.user!, profile);
    endAuthenticSession(cookies);
    redirect(303, localizeHref(locals.lang, '/'));
  }
};
