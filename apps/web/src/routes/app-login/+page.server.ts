import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { APP_CALLBACK, appLoginAvailable, CHALLENGE, createAppCode, STATE } from '$lib/server/appLogin';

/** The iPhone app opens this page to log someone in. */
function ask(url: URL) {
  const challenge = url.searchParams.get('challenge') ?? '';
  const state = url.searchParams.get('state') ?? '';
  if (!CHALLENGE.test(challenge) || !STATE.test(state)) throw error(400, 'Open the login from the Arabic Diraco app.');
  if (!appLoginAvailable()) throw error(503, 'Logging in is not available right now.');
  return { challenge, state };
}

export const load: PageServerLoad = async ({ url, locals, setHeaders }) => {
  ask(url);
  if (!locals.user) throw redirect(303, `/auth?redirectTo=${encodeURIComponent(url.pathname + url.search)}`);
  setHeaders({ 'cache-control': 'no-store' });
  return {};
};

export const actions: Actions = {
  default: async ({ url, locals }) => {
    const { challenge, state } = ask(url);
    if (!locals.user) throw redirect(303, `/auth?redirectTo=${encodeURIComponent(url.pathname + url.search)}`);
    throw redirect(303, `${APP_CALLBACK}?${new URLSearchParams({ code: createAppCode(locals.user, challenge), state })}`);
  }
};
