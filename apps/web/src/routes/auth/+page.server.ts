import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { safeRedirectPath } from '$lib/server/authFlow';
import { loginWays } from '$lib/server/loginWays';

/** Pages that are only there for members, to say which one someone was looking for. */
const MEMBER_PAGES: Record<string, string> = {
  messages: 'Messages',
  profile: 'Your profile',
  workspace: 'Your workspace',
  notifications: 'Notifications',
  playlists: 'Playlists',
  meetings: 'Your meetings'
};

export const load: PageServerLoad = async ({ url, locals, setHeaders }) => {
  const redirectTo = safeRedirectPath(
    url.searchParams.get('redirectTo') ?? url.searchParams.get('returnTo'),
    '/'
  );
  if (locals.user) throw redirect(303, redirectTo);

  setHeaders({ 'cache-control': 'no-store' });

  const ways = loginWays();
  return {
    redirectTo,
    wanted: MEMBER_PAGES[redirectTo.split(/[/?#]/)[1] ?? ''] ?? null,
    authenticConfigured: ways.authentic,
    legacyAuthConfigured: ways.central
  };
};
