/** Languages the DIRACO site can be shown in. The content itself stays as written in the CMS. */
export const languages = ['en', 'ar'] as const;
export type Language = (typeof languages)[number];

export const LANGUAGE_COOKIE = 'diraco_lang';

/** Only known languages are accepted; anything else falls back to English. */
export function parseLanguage(value: string | null | undefined): Language {
  return value === 'ar' ? 'ar' : 'en';
}

export function textDirection(lang: Language): 'rtl' | 'ltr' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}
