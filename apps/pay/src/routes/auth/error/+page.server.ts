import type { PageServerLoad } from './$types';
import { authErrors, type AuthErrorReason } from '$lib/server/authFlow';

/** Shows why sign-in did not work. Messages are fixed per reason; nothing from the URL is echoed. */
export const load: PageServerLoad = async ({ url, setHeaders }) => {
  const param = url.searchParams.get('reason') ?? 'failed';
  const reason = (Object.prototype.hasOwnProperty.call(authErrors, param) ? param : 'failed') as AuthErrorReason;
  setHeaders({ 'cache-control': 'no-store' });
  return { ...authErrors[reason] };
};
