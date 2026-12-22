import { ar } from './ar';

export const LANGS = ['en', 'ar'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = 'en';

export function isLang(value: unknown): value is Lang {
  return value === 'en' || value === 'ar';
}

/** The language in the address ("/ar/news" → "ar"), or null when there is none. */
export function langFromPath(pathname: string): Lang | null {
  const first = pathname.split('/')[1];
  return isLang(first) ? first : null;
}

/** "/ar/news" → "/news", "/ar" → "/". Addresses without a language are returned unchanged. */
export function stripLang(pathname: string): string {
  const lang = langFromPath(pathname);
  return lang ? pathname.slice(lang.length + 1) || '/' : pathname;
}

/** Adds the language to a link on this site. External links, mailto: and tel: are returned unchanged. */
export function localizeHref(lang: Lang, href: string): string {
  if (!href.startsWith('/') || href.startsWith('//') || langFromPath(href.split(/[?#]/)[0])) return href;
  return `/${lang}${href.replace(/^\/(?=$|[?#])/, '')}`;
}

/** Texts changed in Admin, by language and then by the site's own English wording (or `#noun.form`). */
export type TextOverrides = Record<Lang, Record<string, string>>;

let changed: TextOverrides = { en: {}, ar: {} };

/** The same for every visitor: set by the server before each page and by the root layout in the browser. */
export function setTexts(texts: TextOverrides): void {
  changed = texts;
}

function changedText(lang: Lang, key: string): string | undefined {
  return Object.hasOwn(changed[lang], key) ? changed[lang][key] : undefined;
}

/** Texts are looked up by their English wording; a missing translation shows the English text. */
export function translate(lang: Lang, text: string, vars: Record<string, string | number> = {}): string {
  const template = changedText(lang, text) ?? (lang === 'ar' ? (ar[text] ?? text) : text);
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}

type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

const PLURALS = {
  property: {
    en: { one: '{n} property', other: '{n} properties' },
    ar: { zero: 'لا توجد عقارات', one: 'عقار واحد', two: 'عقاران', few: '{n} عقارات', many: '{n} عقارًا', other: '{n} عقار' }
  },
  listing: {
    en: { one: '{n} listing', other: '{n} listings' },
    ar: { zero: 'لا توجد إعلانات', one: 'إعلان واحد', two: 'إعلانان', few: '{n} إعلانات', many: '{n} إعلانًا', other: '{n} إعلان' }
  },
  activeListing: {
    en: { one: '{n} active listing', other: '{n} active listings' },
    ar: {
      zero: 'لا توجد إعلانات نشطة',
      one: 'إعلان نشط واحد',
      two: 'إعلانان نشطان',
      few: '{n} إعلانات نشطة',
      many: '{n} إعلانًا نشطًا',
      other: '{n} إعلان نشط'
    }
  },
  specialist: {
    en: { one: '{n} licensed specialist across Dubai', other: '{n} licensed specialists across Dubai' },
    ar: {
      zero: 'لا يوجد متخصصون حاليًا',
      one: 'متخصص مرخّص واحد في دبي',
      two: 'متخصصان مرخّصان في دبي',
      few: '{n} متخصصين مرخّصين في دبي',
      many: '{n} متخصصًا مرخّصًا في دبي',
      other: '{n} متخصص مرخّص في دبي'
    }
  },
  guide: {
    en: { one: '{n} guide', other: '{n} guides' },
    ar: { zero: 'لا توجد إجابات', one: 'إجابة واحدة', two: 'إجابتان', few: '{n} إجابات', many: '{n} إجابة', other: '{n} إجابة' }
  },
  bed: {
    en: { other: '{n} bed' },
    ar: { one: 'غرفة نوم واحدة', two: 'غرفتا نوم', few: '{n} غرف نوم', other: '{n} غرفة نوم' }
  },
  bath: {
    en: { other: '{n} bath' },
    ar: { zero: 'بلا حمّامات', one: 'حمّام واحد', two: 'حمّامان', few: '{n} حمّامات', many: '{n} حمّامًا', other: '{n} حمّام' }
  },
  year: {
    en: { one: '{n} year', other: '{n} years' },
    ar: { one: 'سنة واحدة', two: 'سنتان', few: '{n} سنوات', other: '{n} سنة' }
  }
} satisfies Record<string, Record<Lang, PluralForms>>;

export type CountNoun = keyof typeof PLURALS;

/** A number with its noun, e.g. "3 properties" / "3 عقارات". Arabic has up to six forms. */
export function countOf(lang: Lang, noun: CountNoun, n: number): string {
  const forms: PluralForms = PLURALS[noun][lang];
  const rule = new Intl.PluralRules(lang).select(n);
  const form = forms[rule] ? rule : 'other';
  return (changedText(lang, `#${noun}.${form}`) ?? forms[form] ?? forms.other).replace('{n}', String(n));
}

export interface CountText {
  key: string;
  noun: CountNoun;
  form: Intl.LDMLPluralRule;
  en: string | null;
  ar: string | null;
}

/** Every form of the counted nouns; a language that does not use a form has null there. */
export function countTexts(): CountText[] {
  const order: Intl.LDMLPluralRule[] = ['zero', 'one', 'two', 'few', 'many', 'other'];
  return (Object.keys(PLURALS) as CountNoun[]).flatMap((noun) => {
    const en: PluralForms = PLURALS[noun].en;
    const arabic: PluralForms = PLURALS[noun].ar;
    return order
      .filter((form) => en[form] || arabic[form])
      .map((form) => ({ key: `#${noun}.${form}`, noun, form, en: en[form] ?? null, ar: arabic[form] ?? null }));
  });
}

export interface OwnText {
  key: string;
  /** null: this language does not use the text. */
  en: string | null;
  ar: string | null;
}

/** Every text that can be changed in Admin, as the site itself writes it. */
export function ownTexts(): OwnText[] {
  return [
    ...Object.entries(ar).map(([key, arabic]) => ({ key, en: key, ar: arabic })),
    ...countTexts().map(({ key, en, ar: arabic }) => ({ key, en, ar: arabic }))
  ];
}

let keys: Set<string> | undefined;

export function translationKeys(): Set<string> {
  keys ??= new Set(ownTexts().map((item) => item.key));
  return keys;
}

/** Lower-cases and evens out Arabic spelling variants, so "احياء" finds "أحياء". */
export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}
