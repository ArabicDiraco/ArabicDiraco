import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { localizeHref } from '$lib/i18n';
import { isAuthenticConfigured } from '$lib/server/authenticAuth';

export const load: PageServerLoad = async ({ locals, url }) => {
  const wanted = url.searchParams.get('next') || '/account';
  // Only addresses on this site: "//host" and "/\host" would leave it.
  const next = localizeHref(locals.lang, /^\/(?![/\\])/.test(wanted) ? wanted : '/account');
  if (locals.user) redirect(303, next);
  return {
    next,
    authenticConfigured: isAuthenticConfigured()
  };
};
