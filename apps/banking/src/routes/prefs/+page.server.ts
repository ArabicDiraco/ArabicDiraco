import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { safeNext } from '$lib/server/session';

export const load: PageServerLoad = () => redirect(303, '/');

const year = 60 * 60 * 24 * 365;

/** Language and theme are plain forms, so they work before any script has loaded. */
export const actions: Actions = {
  default: async ({ request, cookies, url }) => {
    const form = await request.formData();
    const opts = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: url.protocol === 'https:', maxAge: year };
    const lang = form.get('lang');
    if (lang === 'en' || lang === 'ar') cookies.set('bk_lang', lang, opts);
    const theme = form.get('theme');
    if (theme === 'light' || theme === 'dark') cookies.set('bk_theme', theme, opts);
    redirect(303, safeNext(typeof form.get('next') === 'string' ? (form.get('next') as string) : '/'));
  }
};
