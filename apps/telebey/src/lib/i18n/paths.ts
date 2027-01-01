export const LANGS = ['en', 'ar'] as const;
export type Lang = (typeof LANGS)[number];

/** Served once, without a language in front. */
const UNPREFIXED = /^\/(?:api|authentic|explorer|media|stickers\/.+|products|brand|_app)(?:\/|$)|\.\w{2,11}$/;

export function langOf(pathname: string): Lang | null {
  const first = pathname.split('/', 2)[1];
  return (LANGS as readonly string[]).includes(first) ? (first as Lang) : null;
}

export function stripLang(pathname: string): string {
  return langOf(pathname) ? pathname.slice(3) || '/' : pathname;
}

export function hasLanguage(pathname: string): boolean {
  return !UNPREFIXED.test(pathname);
}

export function localise(href: string, lang: Lang): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  const [, pathname, rest] = /^([^?#]*)(.*)$/s.exec(href)!;
  if (langOf(pathname) || !hasLanguage(pathname)) return href;
  return `/${lang}${pathname === '/' ? '' : pathname}${rest}`;
}
