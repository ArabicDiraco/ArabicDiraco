import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { localizeHref } from '$lib/i18n';

/** Mobile web return route after AUTHENTIC sends the user back from the iOS app. */
export const load: PageServerLoad = async ({ locals, setHeaders }) => {
  if (locals.user) redirect(303, localizeHref(locals.lang, '/account'));
  setHeaders({ 'cache-control': 'no-store' });
  return {
    fallbackRedirect: localizeHref(locals.lang, '/account')
  };
};
