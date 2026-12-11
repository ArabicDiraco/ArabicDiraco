import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { login, safeNext, storeSession } from '$lib/server/session';

export const load: PageServerLoad = ({ locals, url }) => {
  if (locals.token) redirect(303, safeNext(url.searchParams.get('next')));
  return {};
};

export const actions: Actions = {
  default: async ({ request, cookies, fetch, url }) => {
    const form = await request.formData();
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    if (!email || !password) return fail(400, { email, failed: true });
    let auth;
    try {
      auth = await login(fetch, email, password);
    } catch {
      return fail(503, { email, unavailable: true });
    }
    if (!auth) return fail(401, { email, failed: true });
    storeSession(cookies, auth, url.protocol === 'https:');
    redirect(303, safeNext(url.searchParams.get('next')));
  }
};
