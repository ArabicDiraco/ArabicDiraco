import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { LANGUAGE_COOKIE, parseLanguage } from '$lib/language';
import { safeRedirectPath } from '$lib/server/authFlow';
import { secureCookies } from '$lib/server/centralAuth';

/** Remembers the chosen language in a cookie and returns to the same page. */
export const POST: RequestHandler = async ({ request, cookies }) => {
  const form = await request.formData();
  const lang = parseLanguage(form.get('lang')?.toString());
  cookies.set(LANGUAGE_COOKIE, lang, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookies(),
    maxAge: 60 * 60 * 24 * 365
  });
  redirect(303, safeRedirectPath(form.get('redirectTo')?.toString()));
};
