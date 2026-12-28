/** Colours as people pick them (#rrggbb) and as the designs mix them (OKLab: a mix of blue and yellow doesn't turn grey). */
export type Lab = [number, number, number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function lab(hex: string): Lab {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLinear(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  ];
}

/** How light a colour looks, from 0 to 1. */
export const lightness = (hex: string) => lab(hex)[0];

/** Red, green and blue, in linear light. Below 0 or above 1: no screen can show it. */
function rgbOf([l, a, b]: Lab): number[] {
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S
  ];
}
export const inGamut = (c: Lab) => rgbOf(c).every((v) => v > -0.002 && v < 1.002);

/** From lightness (0 to 1), strength (0 to about 0.3) and hue (degrees) to #rrggbb. Too strong for a screen: less strength. */
export function hex(l: number, strength: number, hue: number): string {
  const h = (hue * Math.PI) / 180;
  let c = strength;
  while (c > 0.001 && !inGamut([l, c * Math.cos(h), c * Math.sin(h)])) c *= 0.94;
  return `#${rgbOf([l, c * Math.cos(h), c * Math.sin(h)])
    .map((v) => Math.min(1, Math.max(0, v)))
    .map((v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0'))
    .join('')}`;
}
