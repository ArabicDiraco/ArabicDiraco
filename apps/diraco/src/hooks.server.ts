import type { Handle } from '@sveltejs/kit';
import { getSessionUser } from '$lib/server/session';
import { LANGUAGE_COOKIE, parseLanguage, textDirection } from '$lib/language';

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.user = await getSessionUser(event.cookies).catch(() => null);
  const lang = parseLanguage(event.cookies.get(LANGUAGE_COOKIE));
  event.locals.lang = lang;
  return resolve(event, {
    transformPageChunk: ({ html }) => html.replace('<html lang="en">', `<html lang="${lang}" dir="${textDirection(lang)}">`)
  });
};
