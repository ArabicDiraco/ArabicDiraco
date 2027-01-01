// The pens and characters behind the stickers, the shop pictures and the banner film.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import opentype from 'opentype.js';

const buf = readFileSync(createRequire(import.meta.url).resolve('@fontsource/gabarito/files/gabarito-latin-900-normal.woff'));
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

export const C = {
  ink: '#10203A', blue: '#2296F3', deep: '#0B62C4', sky: '#BFE1FC', yellow: '#FFC72C', gold: '#E9A800',
  coral: '#FF6B4A', mint: '#3CC8A0', white: '#FFFFFF', grey: '#B9C4D0', pale: '#EAF4FE', tea: '#C97B3D'
};

export const W = 9;
export const shape = (d, fill = 'none', w = W, stroke = C.ink) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
export const line = (d, w = W, stroke = C.ink) => shape(d, 'none', w, stroke);
export const dot = (x, y, rx, fill = C.ink, ry = rx) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
export const ring = (x, y, r, fill, w = W) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${C.ink}" stroke-width="${w}"/>`;
export const box = (x, y, w, h, r, fill, sw = W) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${C.ink}" stroke-width="${sw}"/>`;
export const flat = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
export const g = (t, ...c) => `<g transform="${t}">${c.join('')}</g>`;

/** Lettering converted to outlines, centred on x, so it looks the same in every app. */
export function letters(text, x, y, size, fill = C.ink, rot = 0) {
  const width = font.getAdvanceWidth(text, size);
  const d = font.getPath(text, x - width / 2, y, size).toPathData(1);
  return `<path d="${d}" fill="${fill}"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''}/>`;
}

/** The Telebey SIM: rounded card, one notched corner. */
export function sim(x, y, w, h, fill, r = 26, n = 52, sw = W) {
  return shape(
    `M${x + r} ${y}H${x + w - n}L${x + w} ${y + n}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`,
    fill, sw
  );
}
export function chip(x, y, w, h, sw = 6) {
  const a = x + w / 3, b = x + (2 * w) / 3, m = y + h / 2;
  return box(x, y, w, h, 12, C.yellow, sw) + line(`M${a} ${y}V${y + h}M${b} ${y}V${y + h}M${x} ${m}H${a}M${b} ${m}H${x + w}`, sw - 1);
}
export const cheeks = (x, y, gap) => dot(x - gap, y, 11, C.coral, 7) + dot(x + gap, y, 11, C.coral, 7);
export const eyes = {
  open: (x, y, d) => dot(x - d, y, 9, C.ink, 12) + dot(x + d, y, 9, C.ink, 12) + dot(x - d + 3, y - 4, 3, C.white) + dot(x + d + 3, y - 4, 3, C.white),
  happy: (x, y, d) => line(`M${x - d - 13} ${y + 5}q13 -19 26 0M${x + d - 13} ${y + 5}q13 -19 26 0`, 8),
  shut: (x, y, d) => line(`M${x - d - 13} ${y}q13 13 26 0M${x + d - 13} ${y}q13 13 26 0`, 8),
  sad: (x, y, d) => dot(x - d, y, 8, C.ink, 10) + dot(x + d, y, 8, C.ink, 10) + line(`M${x - d - 15} ${y - 17}l22 -9M${x + d + 15} ${y - 17}l-22 -9`, 7)
};
export const mouth = {
  smile: (x, y) => line(`M${x - 16} ${y}q16 17 32 0`, 8),
  grin: (x, y) => shape(`M${x - 21} ${y}H${x + 21}Q${x + 17} ${y + 27} ${x} ${y + 27}T${x - 21} ${y}Z`, C.coral, 7),
  frown: (x, y) => line(`M${x - 15} ${y + 11}q15 -17 30 0`, 8),
  oh: (x, y) => dot(x, y + 7, 9, C.ink, 11),
  wobble: (x, y) => line(`M${x - 20} ${y + 6}q7 -11 14 0t14 0t12 0`, 7)
};
/** Bey: a SIM card with a face, a chip and thin legs. */
export function bey({ x = 166, y = 120, w = 180, h = 226, fill = C.blue, e = 'open', m = 'smile', legs = true, blush = true } = {}) {
  const cx = x + w / 2 - 4, ey = y + 72;
  return (
    (legs ? line(`M${x + 58} ${y + h}v38h-18M${x + w - 58} ${y + h}v38h18`, 11) : '') +
    sim(x, y, w, h, fill) + chip(x + w / 2 - 38, y + h - 86, 76, 60) +
    (blush ? cheeks(cx, ey + 22, 52) : '') + eyes[e](cx, ey, 30) + mouth[m](cx, ey + 24)
  );
}
export const heart = (x, y, s, fill = C.coral, w = W) =>
  g(`translate(${x} ${y}) scale(${s})`, shape('M0 34C-58 -4 -38 -46 -14 -40C-4 -38 0 -28 0 -24C0 -28 4 -38 14 -40C38 -46 58 -4 0 34Z', fill, w / s));
export const arcs = (x, y, radii, w = 11, stroke = C.ink) =>
  radii.map((r) => line(`M${x - r * 0.72} ${y - r * 0.7}A${r} ${r} 0 0 1 ${x + r * 0.72} ${y - r * 0.7}`, w, stroke)).join('');
