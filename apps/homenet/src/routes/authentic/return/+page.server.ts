import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { localizeHref } from '$lib/i18n';
import { AUTHENTIC_PENDING_COOKIE } from '$lib/server/authenticAuth';

/** Mobile web return route after AUTHENTIC sends the user back from the iOS app. */
export const load: PageServerLoad = async ({ cookies, locals, setHeaders }) => {
  if (locals.user) redirect(303, localizeHref(locals.lang, '/account'));
  setHeaders({ 'cache-control': 'no-store' });
  return {
    /** This browser did not start a sign in, so it was the HomeNet phone app, which finishes it itself. */
    fromApp: !cookies.get(AUTHENTIC_PENDING_COOKIE),
    fallbackRedirect: localizeHref(locals.lang, '/account')
  };
};
