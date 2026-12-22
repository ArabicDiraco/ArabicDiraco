import { derived } from 'svelte/store';
import { page } from '$app/stores';
import { DEFAULT_LANG, countOf, langFromPath, localizeHref, translate, type CountNoun } from './index';

/** Language of the page being shown, taken from its address. */
export const lang = derived(page, ($page) => langFromPath($page.url.pathname) ?? DEFAULT_LANG);

/** `$t('Search')` */
export const t = derived(
  lang,
  ($lang) => (text: string, vars?: Record<string, string | number>) => translate($lang, text, vars)
);

/** `$count('property', 3)` */
export const count = derived(lang, ($lang) => (noun: CountNoun, n: number) => countOf($lang, noun, n));

/** `href={$href('/agents')}` */
export const href = derived(lang, ($lang) => (path: string) => localizeHref($lang, path));
