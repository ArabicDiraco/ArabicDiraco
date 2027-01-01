import { normalizeSearch, translate, type Lang } from '$lib/i18n';
import { contentAr } from './contentAr';
import { AREAS } from './dubaiMarket';
import type { ArabicTexts, HomeNetAgent, HomeNetNewsItem, HomeNetProperty } from './homenetStore';

const plain = (text: string) => text.trim().toLowerCase();
const known = new Map([...AREAS.map((a) => [a.en, a.ar]), ...Object.entries(contentAr)].map(([en, ar]) => [plain(en), ar]));

/** What people wrote, in the visitor's language: known places, features and starting texts. The rest stays as it is. */
function content(lang: Lang, text: string): string {
  return lang === 'ar' ? (known.get(plain(text)) ?? text) : text;
}

/** One field in the visitor's language: Arabic from Admin, else the starting translations, else as written. */
function field(lang: Lang, ar: ArabicTexts, name: string, text: string): string {
  const own = ar[name];
  return lang === 'ar' && typeof own === 'string' && own ? own : content(lang, text);
}

/** The Arabic a visitor sees now, to edit in Admin. Fields without Arabic are empty; a list is there as a whole. */
export function arabicTexts(item: { ar: ArabicTexts }, names: string[]): ArabicTexts {
  return Object.fromEntries(
    names.map((name) => {
      const value = (item as unknown as Record<string, unknown>)[name];
      if (Array.isArray(value)) {
        const list = value.map(String);
        return [name, item.ar[name] ?? (list.some((v) => known.has(plain(v))) ? list.map((v) => content('ar', v)) : [])];
      }
      return [name, item.ar[name] || known.get(plain(String(value))) || ''];
    })
  );
}

export const AGENT_TEXTS = ['name', 'agency', 'role', 'city', 'bio'];
export const PROPERTY_TEXTS = ['title', 'city', 'neighborhood', 'address', 'description', 'amenities'];
export const NEWS_TEXTS = ['title', 'category', 'summary', 'body', 'author'];

const arabicWords = (ar: ArabicTexts) => Object.values(ar).flat();

/** Searchable in both languages, whichever one the page is in. */
function searchTextOf(fields: (string | null | undefined)[], arabicExtras: string[] = []): string {
  const texts = fields.filter((f): f is string => !!f);
  return normalizeSearch([...texts, ...texts.map((f) => content('ar', f)), ...arabicExtras].join(' '));
}

export function localizeAgent(agent: HomeNetAgent, lang: Lang) {
  return {
    ...agent,
    name: field(lang, agent.ar, 'name', agent.name),
    agency: field(lang, agent.ar, 'agency', agent.agency),
    role: field(lang, agent.ar, 'role', agent.role),
    city: field(lang, agent.ar, 'city', agent.city),
    bio: field(lang, agent.ar, 'bio', agent.bio),
    searchText: searchTextOf([agent.name, agent.agency, agent.role, agent.city, agent.bio], arabicWords(agent.ar))
  };
}

export function localizeProperty(p: HomeNetProperty, lang: Lang) {
  return {
    ...p,
    title: field(lang, p.ar, 'title', p.title),
    city: field(lang, p.ar, 'city', p.city),
    neighborhood: field(lang, p.ar, 'neighborhood', p.neighborhood),
    address: field(lang, p.ar, 'address', p.address),
    description: field(lang, p.ar, 'description', p.description),
    amenities:
      lang === 'ar' && Array.isArray(p.ar.amenities) && p.ar.amenities.length
        ? p.ar.amenities
        : p.amenities.map((a) => content(lang, a)),
    // An advisor waiting for approval is not shown to visitors yet.
    agent: p.agent?.verified ? localizeAgent(p.agent, lang) : null,
    cityNames: [p.city, field('ar', p.ar, 'city', p.city)],
    searchText: searchTextOf(
      [p.title, p.city, p.neighborhood, p.address, p.category, p.purpose, p.description, ...p.amenities],
      [translate('ar', p.category), translate('ar', p.purpose === 'rent' ? 'Rent' : 'Buy'), ...arabicWords(p.ar)]
    )
  };
}

/** A home for the open API: without what is only for its owner and Admin, or an advisor who is not approved. */
export function openProperty({ review: _review, reviewNote: _note, ...p }: HomeNetProperty) {
  return { ...p, agent: p.agent?.verified ? p.agent : null };
}

export function localizeNews(n: HomeNetNewsItem, lang: Lang) {
  return {
    ...n,
    title: field(lang, n.ar, 'title', n.title),
    category: field(lang, n.ar, 'category', n.category),
    summary: field(lang, n.ar, 'summary', n.summary),
    body: field(lang, n.ar, 'body', n.body),
    author: field(lang, n.ar, 'author', n.author),
    searchText: searchTextOf([n.title, n.category, n.summary], arabicWords(n.ar))
  };
}
