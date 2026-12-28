import { RATIO, paint } from './paint';
import { lightCard, type CardRecipe } from './recipe';

/** Where the app that uses the card maker keeps the official logos and the stickers. */
export interface Assets {
  /** The white wordmark, for dark and coloured cards. */
  white: string;
  /** The full logo, for light cards. */
  colour: string;
  sticker: (name: string) => string;
}

/** Wide enough for a sharp picture of 2,000 pixels. */
export const FACE_WIDTH = 2048;
export const FACE_HEIGHT = Math.round(FACE_WIDTH / RATIO);
/** Everything on the card is measured in thousandths of its width. */
const u = FACE_WIDTH / 1000;

/** Where the chip is and how large, in parts of the card's width, and its two colours. */
export const CHIP = { left: 0.066, middle: 0.33, width: 0.1355, height: 0.1051, gold: '#eccf98', silver: '#d3d9e1' } as const;

const INK_DARK = '#121417';
const LATIN = `'Plus Jakarta Sans', 'Inter', system-ui, sans-serif`;
const ARABIC = `'IBM Plex Sans Arabic', 'Plus Jakarta Sans', system-ui, sans-serif`;
const isArabic = (text: string) => /\p{Script=Arabic}/u.test(text);
const font = (text: string, size: number, weight = 600) => `${weight} ${size}px ${isArabic(text) ? ARABIC : LATIN}`;

const pictures = new Map<string, Promise<HTMLImageElement | null>>();
function picture(src: string): Promise<HTMLImageElement | null> {
  let found = pictures.get(src);
  if (!found) {
    const img = new Image();
    img.src = src;
    found = img.decode().then(() => img, () => null);
    pictures.set(src, found);
    // A picture that didn't come may come the next time.
    void found.then((ok) => ok ?? pictures.delete(src));
  }
  return found;
}

/** Text no wider than `max`: a long name gets smaller letters. */
function fitted(c: CanvasRenderingContext2D, text: string, size: number, max: number, weight = 600): number {
  c.font = font(text, size, weight);
  const wide = c.measureText(text).width;
  if (wide <= max) return size;
  const smaller = (size * max) / wide;
  c.font = font(text, smaller, weight);
  return smaller;
}

/** Three waves next to the chip: hold the card to pay. */
function waves(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  c.lineWidth = size * 0.13;
  c.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const r = size * (0.3 + i * 0.34);
    c.beginPath();
    c.arc(x - size * 0.2, y, r, -0.62, 0.62);
    c.stroke();
  }
}

/** What the letters on one side look like: dark or white, and how much shadow keeps white ones readable on light colours. */
interface Ink {
  dark: boolean;
  shadow: number;
}
type Inks = Record<'logo' | 'waves' | 'name' | 'text' | 'brand', Ink>;
const small = { canvas: null as HTMLCanvasElement | null, key: '', inks: null as Inks | null };

/** Looks at the design in the places where the letters come. */
export function inks(recipe: Pick<CardRecipe, 'style' | 'colours' | 'seed'>): Inks {
  const key = [recipe.style, recipe.colours, recipe.seed].join();
  if (small.inks && small.key === key) return small.inks;
  small.canvas ??= Object.assign(document.createElement('canvas'), { width: 64, height: 40 });
  const c = small.canvas.getContext('2d', { willReadFrequently: true });
  const seen = !!c && paint(small.canvas, recipe);
  /** How light a part of the card is: 0 is black, 1 is white. Half of the answer is its lightest quarter. */
  const light = (x: number, y: number, w: number, h: number) => {
    const { data } = c!.getImageData(x, y, w, h);
    const all: number[] = [];
    for (let i = 0; i < data.length; i += 4) all.push(0.2126 * (data[i] / 255) ** 2.2 + 0.7152 * (data[i + 1] / 255) ** 2.2 + 0.0722 * (data[i + 2] / 255) ** 2.2);
    all.sort((a, b) => b - a);
    const mean = (part: number[]) => part.reduce((sum, v) => sum + v, 0) / part.length;
    return (mean(all) + mean(all.slice(0, all.length >> 2))) / 2;
  };
  const ink = (l: number): Ink => ({ dark: l > 0.56, shadow: l > 0.56 ? 0 : Math.round(Math.min(1, Math.max(0, (l - 0.22) / 0.3)) * 5) / 5 });
  if (seen) {
    small.inks = {
      logo: ink(light(4, 3, 24, 8)),
      waves: ink(light(13, 18, 6, 6)),
      name: ink(light(4, 32, 24, 5)),
      // The back is a little darker than the front, see scene.ts.
      text: ink(light(4, 30, 26, 7) * 0.86),
      brand: ink(light(42, 30, 18, 7) * 0.86)
    };
  } else {
    const whole: Ink = { dark: lightCard(recipe), shadow: 0 };
    small.inks = { logo: whole, waves: whole, name: whole, text: whole, brand: whole };
  }
  small.key = key;
  return small.inks;
}

/** Dark, or white with a soft shadow. */
function use(c: CanvasRenderingContext2D, ink: Ink) {
  c.fillStyle = c.strokeStyle = ink.dark ? INK_DARK : '#ffffff';
  c.shadowColor = `rgba(8, 14, 26, ${0.42 * ink.shadow})`;
  c.shadowBlur = 11 * u;
  c.shadowOffsetY = 1.5 * u;
}

/**
 * What stands on the front, on a see-through background: logo, waves, name and sticker. The chip is an object of its own.
 * `line` stands above the name: the last digits and the date of a card that a bank gave out. Only on the card in the bank
 * itself, never on a picture that people save or share.
 */
export async function drawFront(canvas: HTMLCanvasElement, recipe: CardRecipe, assets: Assets, emptyName: string, line = ''): Promise<void> {
  const name = recipe.name.trim() || emptyName;
  const ink = inks(recipe);
  const { dark } = ink.logo;
  const [logo, sticker] = await Promise.all([
    picture(dark ? assets.colour : assets.white),
    recipe.sticker ? picture(assets.sticker(recipe.sticker)) : null,
    document.fonts?.load(font(name, 40), name).catch(() => null)
  ]);
  canvas.width = FACE_WIDTH;
  canvas.height = FACE_HEIGHT;
  const c = canvas.getContext('2d')!;
  use(c, ink.logo);
  if (logo) {
    // The coloured logo has a little room around it in its file, the white one hasn't.
    const w = (dark ? 372 : 300) * u;
    c.drawImage(logo, (dark ? 56 : 66) * u, (dark ? 48 : 60) * u, w, (w * logo.naturalHeight) / logo.naturalWidth);
  }
  use(c, ink.waves);
  waves(c, 232 * u, 330 * u, 42 * u);
  use(c, ink.name);
  if (sticker) {
    const size = 250 * u;
    c.save();
    c.translate(FACE_WIDTH - 178 * u, FACE_HEIGHT - 196 * u);
    c.rotate(0.12);
    c.shadowColor = 'rgba(0, 0, 0, 0.35)';
    c.shadowBlur = 16 * u;
    c.shadowOffsetY = 5 * u;
    c.drawImage(sticker, -size / 2, -size / 2, size, size);
    c.restore();
  }
  c.textBaseline = 'alphabetic';
  c.direction = 'ltr';
  const room = (recipe.style === 'wing' ? 400 : sticker ? 560 : 780) * u;
  if (line) {
    fitted(c, line, 34 * u, room);
    c.fillText(line, 66 * u, FACE_HEIGHT - 126 * u);
  }
  c.globalAlpha = recipe.name.trim() ? 1 : 0.62;
  fitted(c, name, 44 * u, room);
  c.fillText(name, 66 * u, FACE_HEIGHT - 66 * u);
}

/** What stands on the back: where the card comes from, and what it is not. */
export interface BackWords {
  made: string;
  not: string;
}

/** The back: a magnetic strip, a line for a signature, and the words. */
export async function drawBack(canvas: HTMLCanvasElement, recipe: CardRecipe, assets: Assets, words: BackWords): Promise<void> {
  const ink = inks(recipe);
  const { dark } = ink.brand;
  const [logo] = await Promise.all([
    picture(dark ? assets.colour : assets.white),
    document.fonts?.load(font(words.made, 40), words.made).catch(() => null)
  ]);
  canvas.width = FACE_WIDTH;
  canvas.height = FACE_HEIGHT;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#0b0c0e';
  c.fillRect(0, 74 * u, FACE_WIDTH, 128 * u);
  c.fillStyle = 'rgba(255, 255, 255, 0.92)';
  rounded(c, 66 * u, 262 * u, 560 * u, 84 * u, 10 * u);
  c.fill();
  c.strokeStyle = 'rgba(18, 20, 23, 0.10)';
  c.lineWidth = 2 * u;
  for (let y = 276; y < 344; y += 12) {
    c.beginPath();
    c.moveTo(66 * u, y * u);
    c.lineTo(626 * u, y * u);
    c.stroke();
  }
  if (recipe.name.trim()) {
    c.fillStyle = '#2b57a0';
    c.font = isArabic(recipe.name) ? font(recipe.name, 46 * u) : `italic 600 ${46 * u}px 'Snell Roundhand', 'Segoe Script', 'Bradley Hand', cursive`;
    c.fillText(recipe.name.trim(), 92 * u, 322 * u, 500 * u);
  }
  use(c, ink.text);
  c.textBaseline = 'alphabetic';
  fitted(c, words.made, 28 * u, 620 * u);
  c.fillText(words.made, 66 * u, FACE_HEIGHT - 108 * u);
  c.globalAlpha = 0.72;
  fitted(c, words.not, 24 * u, 620 * u);
  c.fillText(words.not, 66 * u, FACE_HEIGHT - 66 * u);
  c.globalAlpha = 1;
  use(c, ink.brand);
  if (logo) {
    const w = (dark ? 300 : 236) * u;
    const h = (w * logo.naturalHeight) / logo.naturalWidth;
    c.drawImage(logo, FACE_WIDTH - (dark ? 58 : 66) * u - w, FACE_HEIGHT - 58 * u - h, w, h);
  }
}

/** Begins a rectangle with round corners. Phones from before 2022 have no `roundRect`: there the corners are square. */
export function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  if (c.roundRect) c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
}

/** The lines on the chip, dark on light: used as colour and as depth. */
export function drawChip(canvas: HTMLCanvasElement): void {
  const w = (canvas.width = 512), h = (canvas.height = 400);
  const c = canvas.getContext('2d')!;
  const shine = c.createLinearGradient(0, 0, w, h);
  shine.addColorStop(0, '#ffffff');
  shine.addColorStop(0.45, '#d9d9d9');
  shine.addColorStop(0.6, '#f4f4f4');
  shine.addColorStop(1, '#c4c4c4');
  c.fillStyle = shine;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#4a4a4a';
  c.lineWidth = 9;
  const line = (...p: number[]) => {
    c.beginPath();
    c.moveTo(p[0] * w, p[1] * h);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i] * w, p[i + 1] * h);
    c.stroke();
  };
  rounded(c, w * 0.355, h * 0.27, w * 0.29, h * 0.46, 34);
  c.stroke();
  line(0, 0.34, 0.24, 0.34, 0.355, 0.42);
  line(0, 0.66, 0.24, 0.66, 0.355, 0.58);
  line(1, 0.34, 0.76, 0.34, 0.645, 0.42);
  line(1, 0.66, 0.76, 0.66, 0.645, 0.58);
  line(0.5, 0, 0.5, 0.27);
  line(0.5, 0.73, 0.5, 1);
}
