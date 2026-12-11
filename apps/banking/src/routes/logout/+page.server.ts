import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { REFRESH, clearSession, revoke } from '$lib/server/session';

export const load: PageServerLoad = () => redirect(303, '/');

export const actions: Actions = {
  default: async ({ cookies, fetch }) => {
    const refreshToken = cookies.get(REFRESH);
    if (refreshToken) await revoke(fetch, refreshToken);
    clearSession(cookies);
    redirect(303, '/login');
  }
};
