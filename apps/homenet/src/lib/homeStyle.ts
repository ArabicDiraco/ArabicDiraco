import dubai from './assets/hero-dubai.svg?url';
import neighborhood from './assets/hero-neighborhood.svg?url';

/** What a member can change about their own home page. */

export const THEMES = {
  sunset: { label: 'Sunset', panel: '#f7a100', action: '#0071b3', hover: '#005b92', soft: '#fff3d6' },
  brand: { label: 'HomeNet navy', panel: '#14213a', action: '#c04e37', hover: '#9f3d29', soft: '#fdeae5' },
  marina: { label: 'Marina', panel: '#0f6e84', action: '#0b4a5c', hover: '#083846', soft: '#dff3f7' },
  palm: { label: 'Palm', panel: '#2f7d4f', action: '#1d5a36', hover: '#144227', soft: '#e2f4e8' },
  desert: { label: 'Desert', panel: '#b5562f', action: '#7d3518', hover: '#5f270f', soft: '#fbeadf' },
  rose: { label: 'Rose', panel: '#b83262', action: '#7d1f44', hover: '#5e1531', soft: '#fce4ec' },
  /** Colours set in Admin; these four are only the starting point. */
  custom: { label: 'HomeNet colours', panel: '#f7a100', action: '#0071b3', hover: '#005b92', soft: '#fff3d6' }
} as const;

export const BANNERS = {
  dubai: { label: 'Dubai', src: dubai },
  neighborhood: { label: 'Neighbourhood', src: neighborhood },
  pool: { label: 'Pool villa', src: '/homenet/art/banner-pool.webp' },
  evening: { label: 'Evening villa', src: '/homenet/art/banner-evening.webp' },
  arabian: { label: 'Arabian house', src: '/homenet/art/banner-arabian.webp' },
  none: { label: 'No picture', src: '' },
  /** Photo uploaded in Admin. */
  custom: { label: 'HomeNet photo', src: '' }
} as const;

export const SECTIONS = {
  saved: 'Your saved homes',
  searches: 'Your saved searches',
  featured: 'Featured residences',
  listings: 'All properties',
  advisors: 'Verified HomeNet advisors'
} as const;

export const SEARCH_TABS = {
  all: 'All',
  buy: 'Buy',
  rent: 'Rent',
  villa: 'Villas',
  apartment: 'Apartments',
  office: 'Commercial'
} as const;

export type ThemeKey = keyof typeof THEMES;
export type BannerKey = keyof typeof BANNERS;
export type SectionKey = keyof typeof SECTIONS;
export type SearchTab = keyof typeof SEARCH_TABS;

export interface HomeStyle {
  theme: ThemeKey;
  banner: BannerKey;
  title: string;
  corners: 'round' | 'square';
  tab: SearchTab;
  shortcuts: boolean;
  /** Sections to show, in order. */
  sections: SectionKey[];
}

export const TITLE_MAX = 60;

/** Home page for visitors who are not signed in. */
export const GUEST_STYLE: HomeStyle = {
  theme: 'sunset',
  banner: 'dubai',
  title: '',
  corners: 'round',
  tab: 'all',
  shortcuts: true,
  sections: ['featured', 'listings', 'advisors']
};

export const MEMBER_STYLE: HomeStyle = {
  ...GUEST_STYLE,
  sections: ['saved', 'searches', 'featured', 'listings', 'advisors']
};

function pick<K extends string>(options: Record<K, unknown>, value: unknown, fallback: K): K {
  return typeof value === 'string' && Object.hasOwn(options, value) ? (value as K) : fallback;
}

/** Turns stored or submitted values into a valid style; anything unknown becomes the default. */
export function parseHomeStyle(raw: unknown, base: HomeStyle = MEMBER_STYLE): HomeStyle {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const sections = Array.isArray(v.sections)
    ? [...new Set(v.sections)].filter((s): s is SectionKey => typeof s === 'string' && Object.hasOwn(SECTIONS, s))
    : [...base.sections];
  // Search results appear in the listings section, so it always exists.
  if (!sections.includes('listings')) sections.push('listings');
  return {
    theme: pick(THEMES, v.theme, base.theme),
    banner: pick(BANNERS, v.banner, base.banner),
    title: typeof v.title === 'string' ? v.title.trim().slice(0, TITLE_MAX) : '',
    corners: v.corners === 'square' || v.corners === 'round' ? v.corners : base.corners,
    tab: pick(SEARCH_TABS, v.tab, base.tab),
    shortcuts: typeof v.shortcuts === 'boolean' ? v.shortcuts : base.shortcuts,
    sections
  };
}

/** Dark or white text, whichever is easier to read on this colour. */
function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#121417' : '#ffffff';
}

/** CSS variables for a style, for a `style` attribute. */
export function styleVars(
  style: Pick<HomeStyle, 'theme' | 'corners'>,
  custom?: { panel: string; action: string }
): string {
  const theme =
    style.theme === 'custom' && custom
      ? {
          ...custom,
          hover: `color-mix(in srgb, ${custom.action} 80%, black)`,
          soft: `color-mix(in srgb, ${custom.panel} 16%, white)`
        }
      : THEMES[style.theme];
  return [
    `--hn-panel:${theme.panel}`,
    `--hn-panel-ink:${inkOn(theme.panel)}`,
    `--hn-action:${theme.action}`,
    `--hn-action-hover:${theme.hover}`,
    `--hn-soft:${theme.soft}`,
    `--hn-radius:${style.corners === 'square' ? '3px' : '14px'}`
  ].join(';');
}
