import { browser } from '$app/environment';
import { page } from '$app/stores';
import { derived, type Readable } from 'svelte/store';
import type { Page } from '@sveltejs/kit';
import { langOf, localise, stripLang, type Lang } from './paths';

export { localise, stripLang, type Lang } from './paths';

/**
 * Site text. The English sentence is the key: `$t('Pick a SIM')`.
 * Order of preference: the text edited in Admin, the built-in Arabic, the English itself.
 * `pnpm texts` collects every key into catalog.json, which is what Admin lists.
 */
type Params = Record<string, string | number | null | undefined>;

/** Marks a sentence for translation where it is stored; show it with $t(). */
export const tx = (text: string) => text;

/** Sentences the server builds. They reach us filled in, so they are matched back to their key. */
const BUILT = [
  tx('{data} a month'),
  tx('Renew {plan}'),
  tx('Top up {plan}'),
  tx('{days} days for {line}'),
  tx('{data}, {n} days'),
  tx('Adds {data} to {line}'),
  tx('SIM ending {digits}'),
  tx('Only {n} of {name} left in stock.'),
  tx('{name} just sold out.'),
  tx('We can’t deliver {name} right now. Choose another plan.'),
  tx('Telebey Cloud doesn’t take .{ext} files.'),
  tx('That file is too big. The most is {mb} MB.'),
  tx('{name} shared “{item}” with you.'),
  tx('You can now change “{item}”.'),
  tx('You can now only look at “{item}”.'),
  tx('{name} wrote something about “{item}”.'),
  tx('New files came in for “{title}”.'),
  tx('Order at most {n} lines at a time.'),
  tx('Renew at most {n} lines at a time.'),
  tx('Your company can have {n} lines. There’s room for {room} more. Message us if you need more.'),
  tx('“{typed}” isn’t a full email address.')
].map((key) => {
  const names: string[] = [];
  const source = key.split(/(\{\w+\})/).map((part) => {
    if (/^\{\w+\}$/.test(part)) { names.push(part.slice(1, -1)); return '(.+)'; }
    return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  });
  return { key, names, pattern: new RegExp(`^${source.join('')}$`) };
});

/** The noun after a number changes with it. Our sentences are written for 11 and up. */
const FORMS: Record<string, { 1: string; 2?: string; few?: string }> = {
  days: { 1: '1 day' },
  countries: { 1: '1 country' },
  minutes: { 1: '1 minute' },
  files: { 1: '1 file' },
  items: { 1: '1 item' },
  downloads: { 1: '1 download' },
  times: { 1: '1 time' },
  lines: { 1: '1 line' },
  replies: { 1: '1 reply' },
  'يومًا': { 1: 'يوم واحد', 2: 'يومين', few: 'أيام' },
  'دولة': { 1: 'دولة واحدة', 2: 'دولتين', few: 'دول' },
  'دقيقة': { 1: 'دقيقة واحدة', 2: 'دقيقتين', few: 'دقائق' },
  'ملفًا': { 1: 'ملف واحد', 2: 'ملفين', few: 'ملفات' },
  'عنصرًا': { 1: 'عنصر واحد', 2: 'عنصرين', few: 'عناصر' },
  'تنزيلًا': { 1: 'تنزيل واحد', 2: 'تنزيلين', few: 'تنزيلات' },
  'مرة': { 1: 'مرة واحدة', 2: 'مرتين', few: 'مرات' },
  'خطًا': { 1: 'خط واحد', 2: 'خطين', few: 'خطوط' },
  'ردًا': { 1: 'رد واحد', 2: 'ردين', few: 'ردود' }
};

function count(said: string, noun: string): string {
  const n = Number(said);
  const forms = FORMS[noun];
  if (forms && (n === 1 || n === 2) && forms[n]) return forms[n]!;
  return `${said} ${forms?.few && n >= 3 && n <= 10 ? forms.few : noun}`;
}

function translator(edits: Record<string, string>, dict: Record<string, string>) {
  const find = (key: string): string | undefined => edits[key] ?? dict[key];
  return function t(text: string | null | undefined, params?: Params): string {
    if (!text) return '';
    let out = find(text);
    if (out === undefined && !params) {
      for (const b of BUILT) {
        const m = b.pattern.exec(text);
        if (m && find(b.key) !== undefined) return t(b.key, Object.fromEntries(b.names.map((n, i) => [n, m[i + 1]])));
      }
    }
    out ??= text;
    if (!params) return out;
    // Inside an Arabic sentence "$5" would read "5$". An invisible mark keeps the sign in front, as on the price tags.
    if (/[\u0600-\u06ff]/.test(out)) out = out.replace(/\$\{/g, '\u200e${');
    return out.replace(/\{(\w+)\}(?: ([^\s.,{}]+))?/g, (whole, name: string, noun?: string) => {
      const value = params[name];
      if (value === undefined) return whole;
      const said = typeof value === 'string' ? t(value) : String(value ?? '');
      return noun ? count(said, noun) : said;
    });
  };
}

/**
 * A store computed from the current page. It looks up `page` on first use, because this module can load before SvelteKit's
 * stores do. On the server every subscriber computes its own value: a shared one could carry one visitor's page into another's.
 */
function fromPage<T>(compute: (page: Page) => T): Readable<T> {
  let shared: Readable<T> | undefined;
  return {
    subscribe: (run, invalidate) =>
      browser ? (shared ??= derived(page, compute)).subscribe(run, invalidate) : page.subscribe((value) => run(compute(value)))
  };
}

const pageLang = (p: Page): Lang => (p.data?.lang as Lang | undefined) ?? langOf(p.url?.pathname ?? '') ?? 'en';

export const lang = fromPage(pageLang);

export const t = fromPage((p) => translator(p.data?.edits ?? {}, p.data?.dict ?? {}));

/** Between the items of a list. */
export const comma = fromPage((p) => (pageLang(p) === 'ar' ? '، ' : ', '));

/** Puts the current language in front of a path on this site. */
export const l = fromPage((p) => {
  const current = pageLang(p);
  return (href: string) => localise(href, current);
});

/** The current path without its language. */
export const path = fromPage((p) => stripLang(p.url?.pathname ?? '/'));

/** A picture or video that can be swapped in Admin. */
export const media = fromPage((p) => (key: string, original: string): string => p.data?.media?.[key] || original);

/** Whether Admin has left a section of the home page on. */
export const shown = fromPage((p) => (key: string): boolean => !(p.data?.hidden ?? []).includes(key));

export const date = fromPage((p) => {
  const format = new Intl.DateTimeFormat(pageLang(p) === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (iso: string) => format.format(new Date(iso));
});
