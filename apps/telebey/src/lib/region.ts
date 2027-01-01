import { withThe } from '$lib/countries';
import type { Lang } from '$lib/i18n/paths';

/** A country's name from its two letters, ready to use in a sentence: “the Netherlands”, “هولندا”. */
export function regionName(code: string, lang: Lang): string {
  let name = code;
  try { name = new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code; } catch { /* not a country code */ }
  return lang === 'en' ? withThe(name) : name;
}

export const regionList = (codes: string[], lang: Lang): string =>
  new Intl.ListFormat(lang, { type: 'conjunction' }).format(codes.map((c) => regionName(c, lang)));
