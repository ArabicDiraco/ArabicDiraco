import { hex, lab, lightness } from './colour';

/** Everything that makes one card. Small enough for a cookie or a link: see `write` and `read`. */
export interface CardRecipe {
  style: StyleName;
  /** Four colours, #rrggbb. */
  colours: [string, string, string, string];
  /** Another number lays the same colours differently. 0 to 999. */
  seed: number;
  finish: FinishName;
  /** The name on the card, or empty. */
  name: string;
  /** One of the Diraco stickers, or empty. */
  sticker: string;
  backdrop: BackdropName;
}

/** In the order of the numbers in art.glsl.ts and in saved cards: only add at the end. */
export const STYLES = ['glow', 'silk', 'reeds', 'stars', 'dunes', 'wing', 'plain'] as const;
export const FINISHES = ['satin', 'glass', 'metal'] as const;
export const BACKDROPS = ['glass', 'dunes', 'studio'] as const;
export type StyleName = (typeof STYLES)[number];
export type FinishName = (typeof FINISHES)[number];
export type BackdropName = (typeof BACKDROPS)[number];

export interface Design extends Pick<CardRecipe, 'style' | 'colours' | 'seed' | 'finish' | 'backdrop'> {
  key: string;
  name: string;
  ar: string;
}

export const DESIGNS: Design[] = [
  { key: 'diraco', name: 'Diraco', ar: 'درعكو', style: 'wing', colours: ['#0e2a3f', '#fec9b1', '#c1b9d5', '#1688d6'], seed: 0, finish: 'satin', backdrop: 'studio' },
  { key: 'gulf', name: 'Gulf', ar: 'الخليج', style: 'glow', colours: ['#5f9cea', '#7db0ef', '#3d80e2', '#97c0f3'], seed: 12, finish: 'glass', backdrop: 'glass' },
  { key: 'saffron', name: 'Saffron', ar: 'زعفران', style: 'glow', colours: ['#f6b51e', '#f7dc8b', '#7fa6d6', '#d9d3c5'], seed: 41, finish: 'satin', backdrop: 'studio' },
  { key: 'taif', name: 'Taif rose', ar: 'ورد الطائف', style: 'silk', colours: ['#3d0716', '#b3183f', '#f0766f', '#fbd3c2'], seed: 7, finish: 'satin', backdrop: 'studio' },
  { key: 'palm', name: 'Palm', ar: 'نخيل', style: 'silk', colours: ['#0d3a22', '#2f8a4c', '#9ccf7a', '#eef6d8'], seed: 23, finish: 'satin', backdrop: 'dunes' },
  { key: 'dune', name: 'Dune', ar: 'كثيب', style: 'dunes', colours: ['#fbe7cf', '#f3bd8c', '#c9793f', '#6d3517'], seed: 5, finish: 'satin', backdrop: 'dunes' },
  { key: 'oud', name: 'Oud', ar: 'عود', style: 'stars', colours: ['#1b120e', '#4b3020', '#c99b5a', '#0e0907'], seed: 3, finish: 'metal', backdrop: 'dunes' },
  { key: 'mirage', name: 'Mirage', ar: 'سراب', style: 'reeds', colours: ['#0b5563', '#2ca6a0', '#c4ecdc', '#083a48'], seed: 12, finish: 'glass', backdrop: 'studio' },
  { key: 'pearl', name: 'Pearl', ar: 'لؤلؤ', style: 'glow', colours: ['#ffffff', '#dfe6f3', '#f6dfe4', '#e6efe9'], seed: 18, finish: 'glass', backdrop: 'studio' },
  { key: 'dusk', name: 'Dusk', ar: 'غسق', style: 'glow', colours: ['#1688d6', '#c1b9d5', '#fec9b1', '#2a5fb4'], seed: 30, finish: 'glass', backdrop: 'glass' },
  { key: 'night', name: 'Night', ar: 'ليل', style: 'stars', colours: ['#0b1d2c', '#12314a', '#6295d1', '#081521'], seed: 9, finish: 'glass', backdrop: 'glass' },
  { key: 'titanium', name: 'Titanium', ar: 'تيتانيوم', style: 'plain', colours: ['#a39d92', '#cbc6bc', '#e6e2da', '#77726a'], seed: 0, finish: 'metal', backdrop: 'dunes' }
];

/** The card everybody starts with. It has a neighbour on both sides in the row. */
export const FIRST = DESIGNS[1];

export const NAME_MAX = 26;

/** What can be on a card: letters of any script, digits, spaces and . ' ’ - , at most 26 of them. */
export function cleanName(text: string): string {
  const clean = text
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{M}\p{N} .'’\-]/gu, '')
    .replace(/ {2,}/g, ' ')
    .trimStart();
  // By letter: some letters are two characters to a computer.
  return [...clean].slice(0, NAME_MAX).join('');
}

export function fromDesign(design: Design, keep: Partial<CardRecipe> = {}): CardRecipe {
  const { style, colours, seed, finish, backdrop } = design;
  return { name: '', sticker: '', ...keep, style, colours: [...colours], seed, finish, backdrop };
}

/** The design these choices are, or null when someone changed it. */
export function designOf(recipe: CardRecipe): Design | null {
  return DESIGNS.find((d) => d.style === recipe.style && d.seed === recipe.seed && d.colours.join() === recipe.colours.join()) ?? null;
}

/** Whether a card is light as a whole: then its logo and name are dark. face.ts looks closer, at the place of the letters. */
export function lightCard(recipe: Pick<CardRecipe, 'style' | 'colours'>): boolean {
  const l = recipe.colours.map(lightness);
  if (recipe.style === 'wing' || recipe.style === 'plain') return l[0] > 0.78;
  return (l[0] + l[1] + l[2] + l[3]) / 4 > 0.8;
}

/** A gold chip on warm colours, a silver one on the others. */
export const goldChip = (recipe: Pick<CardRecipe, 'colours'>): boolean => recipe.colours.reduce((sum, c) => sum + lab(c)[2], 0) / 4 > 0.012;

/** The plain colours of a design, for CSS: what is there before the real one is painted, or when a browser can't paint it. */
export const plainColours = ({ colours: [a, b, c, d] }: Pick<CardRecipe, 'colours'>): string =>
  `radial-gradient(120% 120% at 12% 8%, ${a}, transparent 62%), radial-gradient(110% 110% at 92% 12%, ${b}, transparent 60%), radial-gradient(120% 120% at 84% 96%, ${c}, transparent 64%), ${d}`;

/** The patterns people can choose for their own colours. The ribbons belong to the design "Diraco". */
export const PATTERNS: { style: StyleName; name: string }[] = [
  { style: 'glow', name: 'Glow' },
  { style: 'silk', name: 'Silk' },
  { style: 'reeds', name: 'Ribbed' },
  { style: 'stars', name: 'Stars' },
  { style: 'dunes', name: 'Dunes' },
  { style: 'plain', name: 'Plain' }
];

/** Four colours that go together: neighbours on the colour circle, from deep to light, or two that stand opposite each other. */
export function newColours(random: () => number = Math.random): CardRecipe['colours'] {
  const hue = random() * 360;
  const kind = random();
  const wide = 14 + random() * 26;
  if (kind < 0.45) return [hex(0.3 + random() * 0.1, 0.13, hue), hex(0.52, 0.17, hue + wide), hex(0.74, 0.12, hue + wide * 2), hex(0.92, 0.05, hue + wide * 3)];
  if (kind < 0.8) {
    const other = hue + 130 + random() * 100;
    return [hex(0.78, 0.15, hue), hex(0.9, 0.07, hue + 20), hex(0.62, 0.14, other), hex(0.86, 0.05, other + 30)];
  }
  return [hex(0.24, 0.05, hue), hex(0.4, 0.1, hue + 12), hex(0.76, 0.12, hue + 40 + random() * 120), hex(0.18, 0.04, hue)];
}

/** A new design from nothing. Name, sticker, finish and background stay. */
export function shuffled(recipe: CardRecipe, random: () => number = Math.random): CardRecipe {
  const styles: StyleName[] = ['glow', 'glow', 'silk', 'silk', 'reeds', 'stars', 'dunes'];
  let next: CardRecipe;
  do {
    next = { ...recipe, style: styles[Math.floor(random() * styles.length)], colours: newColours(random), seed: Math.floor(random() * 1000) };
  } while (next.colours.join() === recipe.colours.join());
  return next;
}

const HEX = /^#[0-9a-f]{6}$/;

/** One card as short text, for a cookie, a link or the browser's storage: "1.2.0a3fae2f7df0….12.1.0.sticker.name". */
export function write(recipe: CardRecipe): string {
  return [
    1,
    STYLES.indexOf(recipe.style),
    recipe.colours.map((c) => c.slice(1)).join(''),
    recipe.seed,
    FINISHES.indexOf(recipe.finish),
    BACKDROPS.indexOf(recipe.backdrop),
    recipe.sticker,
    encodeURIComponent(recipe.name).replaceAll('.', '%2E')
  ].join('.');
}

/** Reads what `write` made. Null for anything else: it can come from a link or an old cookie. */
export function read(text: string | null | undefined): CardRecipe | null {
  const part = String(text ?? '').split('.');
  if (part.length !== 8 || part[0] !== '1') return null;
  const style = STYLES[Number(part[1])];
  const finish = FINISHES[Number(part[4])];
  const backdrop = BACKDROPS[Number(part[5])];
  const colours = (part[2].match(/.{6}/g) ?? []).map((c) => `#${c.toLowerCase()}`);
  const seed = Number(part[3]);
  if (!style || !finish || !backdrop || part[2].length !== 24 || !colours.every((c) => HEX.test(c))) return null;
  if (!Number.isInteger(seed) || seed < 0 || seed > 999 || !/^[a-z0-9-]{0,40}$/.test(part[6])) return null;
  try {
    return { style, finish, backdrop, seed, colours: colours as CardRecipe['colours'], sticker: part[6], name: cleanName(decodeURIComponent(part[7])).trimEnd() };
  } catch {
    return null;
  }
}
