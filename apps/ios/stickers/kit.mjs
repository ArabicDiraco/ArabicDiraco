/** Drawing helpers for the sticker collection. Lettering becomes outlines, so a finished sticker needs no font. */
import opentype from 'opentype.js';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const files = {
  anton: 'anton/400', archivo: 'archivo-black/400', unbounded: 'unbounded/900', bagel: 'bagel-fat-one/400', grotesk: 'space-grotesk/700',
  serif: 'instrument-serif/400', serifItalic: 'instrument-serif/400i', playfair: 'playfair-display/900i', fraunces: 'fraunces/900', mono: 'jetbrains-mono/800',
  spaceMono: 'space-mono/700', stencil: 'saira-stencil-one/400', script: 'shrikhand/400', syne: 'syne/800', abril: 'abril-fatface/400', dela: 'dela-gothic-one/400',
  blockMono: 'rubik-mono-one/400', shoulders: 'big-shoulders-display/900', bodoni: 'bodoni-moda/700', bodoniItalic: 'bodoni-moda/600i', barlow: 'barlow-condensed/700',
  chango: 'chango/400', limelight: 'limelight/400'
};
const loaded = {};
function font(name) {
  if (!loaded[name]) {
    const [family, style] = files[name].split('/');
    const file = require.resolve(`@fontsource/${family}/files/${family}-latin-${parseInt(style)}-${style.endsWith('i') ? 'italic' : 'normal'}.woff`);
    const data = readFileSync(file);
    loaded[name] = opentype.parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  }
  return loaded[name];
}

const n = (v) => +v.toFixed(2);
const round = (commands, f) =>
  commands.map((c) => {
    if (c.type === 'Z') return 'Z';
    const points = [];
    if (c.x1 !== undefined) points.push(f(c.x1, c.y1));
    if (c.x2 !== undefined) points.push(f(c.x2, c.y2));
    points.push(f(c.x, c.y));
    return c.type + points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' ');
  }).join('');

function outline(name, text, spacing = 0) {
  const face = font(name);
  let x = 0;
  const commands = [];
  const glyphs = face.stringToGlyphs(text);
  glyphs.forEach((glyph, i) => {
    if (glyph.index === 0) throw new Error(`${name} has no letter for "${text}"`);
    const path = glyph.getPath(x, 0, 1000);
    commands.push(...path.commands);
    x += (glyph.advanceWidth * 1000) / face.unitsPerEm + spacing;
    if (glyphs[i + 1]) x += (face.getKerningValue(glyph, glyphs[i + 1]) * 1000) / face.unitsPerEm;
  });
  const box = new opentype.Path();
  box.commands = commands;
  return { commands, box: box.getBoundingBox() };
}

export const stretched = [];

/** Lettering that fills a box exactly. Without a height it keeps its own. */
export function text(name, words, x, y, w, h = 0, spacing = 0) {
  const { commands, box } = outline(name, words, spacing);
  const kx = w / (box.x2 - box.x1);
  const ky = h ? h / (box.y2 - box.y1) : kx;
  if (kx / ky > 1.3 || kx / ky < 0.77) stretched.push(`${words} (${name}) ${(kx / ky).toFixed(2)}`);
  return round(commands, (px, py) => [x + (px - box.x1) * kx, y + (py - box.y1) * ky]);
}

/** The same by height, centred on x. */
export function centred(name, words, x, y, h, spacing = 0) {
  const { commands, box } = outline(name, words, spacing);
  const k = h / (box.y2 - box.y1);
  return round(commands, (px, py) => [x + (px - (box.x1 + box.x2) / 2) * k, y + (py - box.y1) * k]);
}

/** The same at a type size on a baseline, so that lines of text match. */
export const typed = (name, words, x, y, size) => round(outline(name, words).commands, (px, py) => [x + (px * size) / 1000, y + (py * size) / 1000]);

/** Letters in different faces side by side, scaled to `w`. `f(i)` gives drop, turn and colour. */
export function mixed(words, faces, x, y, w, h, gap, f) {
  const letters = [...words].map((c, i) => { const { box } = outline(faces[i], c); return { i, c, wide: (h * (box.x2 - box.x1)) / (box.y2 - box.y1) }; });
  const k = w / (letters.reduce((a, l) => a + l.wide, 0) + gap * (letters.length - 1));
  let at = x;
  return letters.map(({ i, c, wide }) => {
    const middle = at + (wide * k) / 2;
    at += (wide + gap) * k;
    const { drop, turn, color } = f(i);
    return group(fill(centred(faces[i], c, 0, (-h * k) / 2, h * k), color), `translate(${n(middle)} ${n(y + drop)}) rotate(${turn})`);
  }).join('');
}

/** Lettering on a circle, centred on `angle` (0 is the top). `under` reads left to right along the bottom. */
export function arc(name, words, cx, cy, r, size, angle = 0, spacing = 0, under = false) {
  const face = font(name);
  const k = size / 1000;
  const glyphs = face.stringToGlyphs(words);
  const widths = glyphs.map((g) => ((g.advanceWidth * 1000) / face.unitsPerEm + spacing) * k);
  const total = widths.reduce((a, b) => a + b, 0) - spacing * k;
  let at = -total / 2;
  const sign = under ? -1 : 1;
  return glyphs.map((glyph, i) => {
    const wide = widths[i] - spacing * k;
    const a = (angle * Math.PI) / 180 + (sign * (at + wide / 2)) / r;
    at += widths[i];
    const turn = under ? a + Math.PI : a;
    const [ox, oy] = [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
    return round(glyph.getPath(0, 0, size).commands, (x, y) => {
      const dx = x - wide / 2;
      return [ox + dx * Math.cos(turn) - y * Math.sin(turn), oy + dx * Math.sin(turn) + y * Math.cos(turn)];
    });
  }).join('');
}

/** Lettering in a unit box, bent by `f(u, v)`. Curves are cut into short lines first. */
export function bent(name, words, f, spacing = 0) {
  const { commands, box } = outline(name, words, spacing);
  const unit = (x, y) => f((x - box.x1) / (box.x2 - box.x1), (y - box.y1) / (box.y2 - box.y1));
  let [px, py, sx, sy] = [0, 0, 0, 0];
  let d = '';
  const put = (x, y) => { const [a, b] = unit(x, y); return `${n(a)} ${n(b)}`; };
  for (const c of commands) {
    if (c.type === 'M') { d += `M${put(c.x, c.y)}`; [sx, sy] = [c.x, c.y]; }
    else {
      const [ex, ey] = c.type === 'Z' ? [sx, sy] : [c.x, c.y];
      for (let i = 1; i <= 10; i++) {
        const t = i / 10, q = 1 - t;
        let x = q * px + t * ex, y = q * py + t * ey;
        if (c.type === 'Q') { x = q * q * px + 2 * q * t * c.x1 + t * t * ex; y = q * q * py + 2 * q * t * c.y1 + t * t * ey; }
        if (c.type === 'C') { x = q ** 3 * px + 3 * q * q * t * c.x1 + 3 * q * t * t * c.x2 + t ** 3 * ex; y = q ** 3 * py + 3 * q * q * t * c.y1 + 3 * q * t * t * c.y2 + t ** 3 * ey; }
        d += `L${put(x, y)}`;
      }
      if (c.type === 'Z') d += 'Z';
      [px, py] = [ex, ey];
      continue;
    }
    [px, py] = [c.x, c.y];
  }
  return d;
}

/* Shapes. Everything is a path, so one shape can be the artwork and the cut line. */
export const fill = (d, color, more = '') => `<path d="${d}" fill="${color}" ${more}/>`;
export const line = (d, color, width = 6, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
export const circle = (x, y, r, ry = r) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(ry)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(ry)} 0 1 0 ${n(-2 * r)} 0Z`;
export const rect = (x, y, w, h, r = 0) =>
  r ? `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}Z` : `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
export const poly = (...p) => 'M' + p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L') + 'Z';
export const ring = (cx, cy, r, count, start = 0) => Array.from({ length: count }, (_, i) => { const a = ((start + (i * 360) / count) * Math.PI) / 180; return [cx + Math.sin(a) * r, cy - Math.cos(a) * r]; });
export const wavy = (cx, cy, r, depth, waves) => 'M' + Array.from({ length: 240 }, (_, i) => { const a = (i / 240) * 2 * Math.PI, q = r + depth * Math.cos(a * waves); return `${n(cx + Math.sin(a) * q)} ${n(cy - Math.cos(a) * q)}`; }).join('L') + 'Z';
export const group = (body, transform, more = '') => `<g transform="${transform}" ${more}>${body}</g>`;
export const deep = (d, dx, dy, steps, color) => Array.from({ length: steps }, (_, i) => `<path d="${d}" fill="${color}" transform="translate(${n((dx * (steps - i)) / steps)} ${n((dy * (steps - i)) / steps)})"/>`).join('');
export const gradient = (id, stops, turn = 90) => `<linearGradient id="${id}" gradientTransform="rotate(${turn} .5 .5)">${stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}</linearGradient>`;
/** Worn ink of an old press: small gaps in the print. */
export const worn = (id, seed = 3, cut = 0.63) => `<filter id="${id}" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="${seed}"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -14 ${14 * cut}"/><feComposite in="SourceGraphic" operator="in"/></filter>`;
export const foil = (id, turn = 25) => gradient(id, [[0, '#B8F3E6'], [0.18, '#C9C6FF'], [0.36, '#FFC4E4'], [0.52, '#FFF0BD'], [0.68, '#B5F5D0'], [0.84, '#B4D5FF'], [1, '#EBC2FF']], turn);
export const silver = (id, turn = 90) => gradient(id, [[0, '#F7F8FA'], [0.3, '#B4B8C0'], [0.5, '#F1F2F4'], [0.72, '#8F949E'], [1, '#D9DCE1']], turn);
/** The mark of the collection: a text cursor, waiting for the next idea. */
export const cursor = (x, y, w, h, color) => fill(rect(x, y, w, h), color);
