import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { isAuthenticConfigured, safeRedirectPath } from '$lib/server/authenticAuth';

export const load: PageServerLoad = async ({ locals, url }) => {
  const next = safeRedirectPath(url.searchParams.get('next') ?? url.searchParams.get('redirectTo'), '/');
  if (locals.user) redirect(303, next);
  return {
    next,
    authenticConfigured: isAuthenticConfigured()
  };
};
