import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { authErrors, type AuthErrorReason } from '$lib/server/authFlow';
import { isAuthenticConfigured } from '$lib/server/authenticAuth';

/** Shows why sign-in did not work. Messages are fixed per reason; nothing from the URL is echoed. */
export const load: PageServerLoad = async ({ url, setHeaders }) => {
  const reason = (url.searchParams.get('reason') ?? 'failed') as AuthErrorReason;
  if (reason === 'unavailable' && isAuthenticConfigured()) {
    throw redirect(303, '/auth');
  }
  const info = authErrors[reason] ?? authErrors.failed;
  setHeaders({ 'cache-control': 'no-store' });
  return { ...info };
};
