import { parseHomeStyle, type HomeStyle } from './homeStyle';
import { bilingual, colour, defaultSettings, object, safeImage, type Bilingual } from './siteSettings';

/** What admins change about the phone app, under Admin → HomeNet → Phone app. */

/** Parts of the app that can be switched off. */
export const APP_PARTS = {
  welcome: 'Welcome pages at the first visit',
  map: 'Map of Dubai',
  house: 'Homes in 3D',
  place: 'Placing a home',
  chat: 'Messages',
  advisors: 'Advisors',
  mortgage: 'Mortgage calculator',
  market: 'Dubai market',
  news: 'News'
} as const;
export type AppPart = keyof typeof APP_PARTS;

/** The welcome pages: their moving picture, and their own texts (translation keys of the app). */
export const WELCOME_PAGES = {
  villa: {
    label: 'Villa with moving palms',
    title: 'Find your home',
    text: 'Villas, apartments and offices in Dubai, to buy or to rent. Say what you want in your own words and see what fits.'
  },
  map: {
    label: 'Map with homes',
    title: 'See where it is',
    text: 'The homes are on our own map of Dubai. Touch a photo to see the price and the rooms.'
  },
  model: {
    label: 'Home in 3D',
    title: 'Walk around it in 3D',
    text: 'Turn the home with your finger and look at every floor, before you go there.'
  },
  ways: {
    label: 'Chat, viewing and own home',
    title: 'Talk, visit, or place your own',
    text: 'Send the owner or advisor a message, plan a viewing, and put your own home online.'
  }
} as const;
export type WelcomeKey = keyof typeof WELCOME_PAGES;

export interface WelcomePage {
  id: WelcomeKey;
  /** Empty: the app's own text. */
  title: Bilingual;
  text: Bilingual;
  /** Own photo instead of the moving picture. */
  image: string;
  on: boolean;
}

export interface AppSettings {
  /** Closed: the app shows `message` and gets no data. */
  open: boolean;
  message: Bilingual;
  /** Older versions are asked to update. 0: every version may come in. */
  minBuild: number;
  /** Where the newest version is. */
  updateUrl: string;
  /** Shown at the top of the home page. */
  notice: Bilingual;
  parts: Record<AppPart, boolean>;
  welcome: WelcomePage[];
  /** Off: the app looks like the site. */
  ownLook: boolean;
  look: { style: HomeStyle; colors: { panel: string; action: string }; bannerImage: string; title: Bilingual };
}

const none = (): Bilingual => ({ en: '', ar: '' });
const PART_KEYS = Object.keys(APP_PARTS) as AppPart[];
const PAGE_KEYS = Object.keys(WELCOME_PAGES) as WelcomeKey[];

export function defaultAppSettings(): AppSettings {
  const { style, colors, bannerImage, title } = defaultSettings();
  return {
    open: true,
    message: none(),
    minBuild: 0,
    updateUrl: '',
    notice: none(),
    parts: Object.fromEntries(PART_KEYS.map((key) => [key, true])) as Record<AppPart, boolean>,
    welcome: PAGE_KEYS.map((id) => ({ id, title: none(), text: none(), image: '', on: true })),
    ownLook: false,
    look: { style, colors, bannerImage, title }
  };
}

/** Turns stored or submitted values into valid settings; anything unknown becomes the default. */
export function parseAppSettings(value: unknown): AppSettings {
  const raw = object(value);
  const base = defaultAppSettings();
  const parts = object(raw.parts);
  const look = object(raw.look);
  const colors = object(look.colors);
  const bannerImage = safeImage(look.bannerImage);
  const style = parseHomeStyle(look.style, base.look.style);
  if (style.banner === 'custom' && !bannerImage) style.banner = base.look.style.banner;
  const build = Math.floor(Number(raw.minBuild));
  const link = typeof raw.updateUrl === 'string' ? raw.updateUrl.trim().slice(0, 500) : '';
  const seen = new Set<WelcomeKey>();
  const welcome = (Array.isArray(raw.welcome) ? raw.welcome : [])
    .map(object)
    .filter((p) => PAGE_KEYS.includes(p.id as WelcomeKey) && !seen.has(p.id as WelcomeKey) && !!seen.add(p.id as WelcomeKey))
    .map(
      (p): WelcomePage => ({
        id: p.id as WelcomeKey,
        title: bilingual(p.title, 60),
        text: bilingual(p.text, 200),
        image: safeImage(p.image),
        on: p.on !== false
      })
    );
  return {
    open: raw.open !== false,
    message: bilingual(raw.message, 300),
    minBuild: Number.isFinite(build) ? Math.min(Math.max(build, 0), 1_000_000) : 0,
    updateUrl: /^https:\/\/[^\s"'<>]+$/i.test(link) ? link : '',
    notice: bilingual(raw.notice, 200),
    parts: Object.fromEntries(PART_KEYS.map((key) => [key, parts[key] !== false])) as Record<AppPart, boolean>,
    // Pages that were not sent keep their place at the end.
    welcome: [...welcome, ...base.welcome.filter((p) => !seen.has(p.id))],
    ownLook: raw.ownLook === true,
    look: {
      style: { ...style, title: '' },
      colors: { panel: colour(colors.panel, base.look.colors.panel), action: colour(colors.action, base.look.colors.action) },
      bannerImage,
      title: bilingual(look.title, 80)
    }
  };
}
