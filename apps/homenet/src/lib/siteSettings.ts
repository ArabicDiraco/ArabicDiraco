import { BANNERS, GUEST_STYLE, SECTIONS, THEMES, parseHomeStyle, type HomeStyle } from './homeStyle';
import { LANGS, type Lang, type TextOverrides } from './i18n';
import { STICKERS, type StickerName } from './stickers';

/** What admins change under Admin → HomeNet → Look & menu. Empty texts mean: use the site's own text. */

export type Bilingual = Record<Lang, string>;

export interface MenuItem {
  id: string;
  label: Bilingual;
  href: string;
  on: boolean;
  /** Only for signed-in members. */
  members: boolean;
}

export interface HomeCard {
  id: string;
  title: Bilingual;
  text: Bilingual;
  href: string;
  sticker: StickerName;
  /** Own picture instead of the sticker. */
  image: string;
  on: boolean;
}

export interface SiteSettings {
  /** Home page for visitors, and for members who did not choose their own style. */
  style: HomeStyle;
  /** For theme `custom`. */
  colors: { panel: string; action: string };
  /** For banner `custom`. */
  bannerImage: string;
  title: Bilingual;
  /** Empty: the HomeNet logo of that language. */
  logo: Bilingual;
  menu: MenuItem[];
  cards: HomeCard[];
  /** The links to the pages of Arabic Diraco at the bottom of every page. */
  family: boolean;
}

/** What pages receive. */
export type PublicSettings = SiteSettings & { texts: TextOverrides };

const none = (): Bilingual => ({ en: '', ar: '' });

/** The site's own texts (translation keys) for the standard menu items and cards. */
export const MENU_TEXTS: Record<string, string> = { advisors: 'Advisors', market: 'Market', mortgage: 'Mortgage', list: 'List' };
export const CARD_TEXTS: Record<string, { title: string; text: string }> = {
  advisors: { title: 'Find a verified advisor', text: '' },
  mortgage: { title: 'Mortgage calculator', text: 'Estimate your AED monthly payment in Dubai' },
  saved: { title: 'Saved wishlist ({n})', text: 'Compare your favorite Dubai homes side by side' },
  market: { title: 'Dubai market insights', text: 'Real prices, rents and yields per area' }
};

export const MAX_MENU = 8;
export const MAX_CARDS = 8;

export function defaultSettings(): SiteSettings {
  const card = (id: string, href: string, sticker: StickerName): HomeCard => ({
    id,
    title: none(),
    text: none(),
    href,
    sticker,
    image: '',
    on: true
  });
  return {
    style: { ...GUEST_STYLE, sections: [...GUEST_STYLE.sections] },
    colors: { panel: '#f7a100', action: '#0071b3' },
    bannerImage: '',
    title: none(),
    logo: none(),
    menu: [
      { id: 'advisors', label: none(), href: '/agents', on: true, members: false },
      { id: 'market', label: none(), href: '/market', on: false, members: false },
      { id: 'mortgage', label: none(), href: '/mortgage', on: true, members: false },
      { id: 'list', label: none(), href: '/submit', on: true, members: true }
    ],
    cards: [
      card('advisors', '/agents', 'advisor'),
      card('mortgage', '/mortgage', 'mortgage'),
      card('saved', '/wishlist', 'saved'),
      card('market', '/market', 'market')
    ],
    family: true
  };
}

type Raw = Record<string, unknown>;
export const object = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function bilingual(v: unknown, max: number): Bilingual {
  const raw = object(v);
  return Object.fromEntries(LANGS.map((lang) => [lang, text(raw[lang], max)])) as Bilingual;
}

/** A page of this site ("/agents") or a web address; anything else, such as `javascript:`, becomes empty. */
export function safeLink(v: unknown): string {
  const link = text(v, 500);
  return /^\/(?![/\\])/.test(link) || /^https?:\/\/[^\s]+$/i.test(link) ? link : '';
}

/** A picture of this site or on https. */
export function safeImage(v: unknown): string {
  const link = text(v, 500);
  return /^\/(?![/\\])[^\s"'()<>]*$/.test(link) || /^https:\/\/[^\s"'()<>]+$/i.test(link) ? link : '';
}

export const colour = (v: unknown, fallback: string) =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback;

function list<T extends { id: string }>(v: unknown, fallback: T[], max: number, read: (raw: Raw) => T | null): T[] {
  if (!Array.isArray(v)) return fallback;
  const seen = new Set<string>();
  return v
    .slice(0, max)
    .map((item) => read(object(item)))
    .filter((item): item is T => !!item && !seen.has(item.id) && !!seen.add(item.id));
}

const readId = (raw: Raw) => (typeof raw.id === 'string' && /^[a-z0-9-]{1,40}$/.test(raw.id) ? raw.id : '');

/** Turns stored or submitted values into valid settings; anything unknown becomes the default. */
export function parseSettings(value: unknown): SiteSettings {
  const raw = object(value);
  const base = defaultSettings();
  const colors = object(raw.colors);
  const bannerImage = safeImage(raw.bannerImage);
  const logo = object(raw.logo);
  const style = parseHomeStyle(raw.style, base.style);
  if (style.banner === 'custom' && !bannerImage) style.banner = base.style.banner;
  return {
    style: { ...style, title: '' },
    colors: { panel: colour(colors.panel, base.colors.panel), action: colour(colors.action, base.colors.action) },
    bannerImage,
    title: bilingual(raw.title, 80),
    logo: { en: safeImage(logo.en), ar: safeImage(logo.ar) },
    menu: list(raw.menu, base.menu, MAX_MENU, (m) => {
      const id = readId(m);
      const href = safeLink(m.href);
      const label = bilingual(m.label, 40);
      if (!id || !href || (!MENU_TEXTS[id] && !label.en && !label.ar)) return null;
      return { id, label, href, on: m.on !== false, members: m.members === true };
    }),
    cards: list(raw.cards, base.cards, MAX_CARDS, (c) => {
      const id = readId(c);
      const href = safeLink(c.href);
      const title = bilingual(c.title, 80);
      if (!id || !href || (!CARD_TEXTS[id] && !title.en && !title.ar)) return null;
      return {
        id,
        title,
        text: bilingual(c.text, 160),
        href,
        sticker: STICKERS.includes(c.sticker as StickerName) ? (c.sticker as StickerName) : 'advisor',
        image: safeImage(c.image),
        on: c.on !== false
      };
    }),
    family: raw.family !== false
  };
}

/** Text in the visitor's language; one that was filled in for only one language is used for both. */
export function pickText(value: Bilingual, lang: Lang, own?: string): string {
  return value[lang] || own || value.en || value.ar;
}

/** Choices for the admin page. */
export const SETTING_OPTIONS = {
  themes: Object.entries(THEMES).map(([key, t]) => ({ key, label: t.label, panel: t.panel, action: t.action })),
  banners: Object.entries(BANNERS).map(([key, b]) => ({ key, label: b.label, src: b.src })),
  sections: Object.entries(SECTIONS).map(([key, label]) => ({ key, label })),
  stickers: STICKERS
};
