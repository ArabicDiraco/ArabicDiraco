import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { safeRedirectPath } from '$lib/server/authFlow';
import { isAuthenticConfigured } from '$lib/server/authenticAuth';
import { isCentralAuthConfigured } from '$lib/server/centralAuth';
import { isSessionStoreConfigured } from '$lib/server/appSession';

export const load: PageServerLoad = async ({ url, locals, setHeaders }) => {
  const redirectTo = safeRedirectPath(
    url.searchParams.get('redirectTo') ?? url.searchParams.get('returnTo'),
    '/'
  );
  if (locals.user) throw redirect(303, redirectTo);

  setHeaders({ 'cache-control': 'no-store' });

  return {
    redirectTo,
    authenticConfigured: isAuthenticConfigured(),
    legacyAuthConfigured: isCentralAuthConfigured() && isSessionStoreConfigured()
  };
};
