import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { walletSettings, walletUserKey } from '$lib/server/wallet';

/** The self-custodial wallet runs in the browser; the server only says which networks exist. */
export const load: PageServerLoad = async ({ locals, url }) => {
  if (!locals.user) redirect(303, `/login?redirectTo=${encodeURIComponent(url.pathname)}`);
  return { wallet: walletSettings(), walletUser: walletUserKey(locals.user.id) };
};
