/**
 * Draws the pictures behind the card at the top of a page, with the same people and the same park as the film.
 *   pnpm -C apps/telebey scenes                              writes static/scenes/*.webp
 *   node scripts/build-scenes.mjs homenet wide-rtl out.png   draws one
 * HomeNet has a photo in static/scenes now, so only the last way still draws that one.
 * The Arabic page has its card on the right, so on a wide screen everything changes sides there. Letters don't.
 */
import { mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { at, backdrop, blob, LOGO, man, mast, mini, n, palm, palms, tree } from './build-film.mjs';
import { arcs, bey, box, C, dot, flat, g, letters, line, ring, shape } from './draw.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** What the man points at is drawn as on the wide picture, where he stands at 952, 856. `move` brings all of that along to a phone. */
const SHOTS = {
  wide: { W: 1920, H: 1080, size: [1920, 1080], land: 690, move: [0, 0], clouds: [[280, 150, 1], [1010, 130, 0.62]], mast: [560, 190, 1], trees: [[120, 830, 1.1, 'MINT'], [330, 790, 0.92, 'GOLD']] },
  phone: { W: 1200, H: 930, size: [1104, 856], land: 596, move: [-732, -44], clouds: [[190, 96, 0.72]], trees: [[26, 690, 0.8, 'GOLD']] }
};
const MAN = [952, 856, 0.98];
const COLORS = [C.yellow, '#FF8A6E', '#5FD6B4', '#4FAEF7'];

/** Letters on something that changes sides. */
const words = (flip) => (text, x, y, size, fill) => (flip ? g(`translate(${x * 2} 0) scale(-1 1)`, letters(text, x, y, size, fill)) : letters(text, x, y, size, fill));

/** Bey with his body where it is on a sticker, so whatever he holds is drawn in the same place. x, y is where he sits or stands. */
const place = (x, y, s, legs, look, ...holds) => g(at(x, y, s), g('translate(-256 -346)', line(legs, 11), bey({ legs: false, ...look }), ...holds));
const SITS = 'M222 340q-6 34 -3 58h-20M290 340q6 34 3 58h20';
const STANDS = 'M224 346v38h-18M288 346v38h18';
const hand = (x, y) => ring(x, y, 15, C.white, 8);

// ── HomeNet: a living room with nobody waiting for a cable ──────────────────
function house(T) {
  const curtain = (x, d) => shape(`M${x} 448H${x + 46 * d}Q${x + 40 * d} 560 ${x + 10 * d} 640H${x}Z`, '#FF8A6E', 6);
  return [
    dot(1490, 880, 440, '#F2BFB0', 40),
    // Upstairs, with the terrace
    box(1586, 196, 226, 150, 14, '#5FD6B4', 8), box(1626, 232, 62, 114, 10, C.white, 7), dot(1676, 292, 5, C.ink), box(1716, 236, 62, 56, 10, '#BFE1FC', 7), line('M1747 238V290', 6),
    palm(1220, 322, 118, 0.62, '#1F9A7A', 0), shape('M1192 318H1250L1242 280H1200Z', C.coral, 7),
    // Walls, floor and roof
    box(1112, 360, 756, 516, 14, '#FFF1C4', 8), flat(1117, 366, 746, 34, 0, '#FBDC93'),
    shape('M1112 792H1868V862Q1868 876 1854 876H1126Q1112 876 1112 862Z', '#FFD3C6', 8),
    box(1080, 312, 820, 62, 18, C.white, 8),
    // The window the signal comes through
    box(1156, 446, 232, 194, 14, '#BFE1FC', 8), palm(1290, 636, 116, 0.55, '#5FA9EC', 0), line('M1272 448V638', 6), curtain(1158, 1), curtain(1386, -1), line('M1140 446H1404', 12),
    arcs(1272, 668, [66, 106, 146], 13, C.deep),
    // The router on its cabinet
    box(1160, 726, 224, 92, 14, '#2F558F', 7), line('M1272 728V816M1250 764V782M1294 764V782', 6), line('M1184 820V838M1360 820V838', 11),
    line('M1222 660V620M1322 660V620', 11), box(1198, 654, 148, 72, 22, C.white, 7), T('5G', 1246, 703, 40), [0, 1, 2].map((i) => dot(1290 + i * 17, 690, 5.5, [C.mint, C.mint, C.yellow][i])).join(''),
    // A picture on the wall
    box(1560, 432, 176, 112, 12, C.white, 7), dot(1690, 472, 17, C.yellow), blob('M1568 536Q1600 484 1640 510Q1680 486 1728 536Z', '#5FD6B4'),
    // The sofa
    box(1442, 612, 400, 170, 44, '#FF8A6E', 8), box(1428, 726, 428, 84, 26, C.coral, 8), line('M1642 730V806', 6), box(1408, 672, 62, 142, 28, '#FF8A6E', 8), box(1802, 672, 56, 142, 26, '#FF8A6E', 8),
    line('M1440 816V838M1828 816V838', 11),
    place(1552, 742, 0.74, SITS, { fill: C.blue, e: 'happy', m: 'grin' },
      line('M166 240Q128 268 160 304M346 240Q384 268 352 304', 11), box(182, 252, 148, 92, 12, C.white, 7), dot(256, 298, 12, C.sky), line('M170 346H342', 13), hand(166, 312), hand(346, 312)),
    place(1722, 742, 0.74, SITS, { fill: C.yellow, e: 'open', m: 'smile' },
      line('M166 236Q124 252 134 206M346 240Q392 262 396 214', 11), g('rotate(10 398 168)', box(372, 124, 54, 92, 12, C.deep, 7), flat(380, 134, 38, 66, 6, C.sky)), hand(134, 196), hand(394, 208))
  ].join('');
}

// ── Business: one person looks after everybody's line ───────────────────────
function office(flip) {
  const row = (i, used) => {
    const y = 348 + i * 72;
    return mini(1232, y, 0.88, COLORS[i]) + box(1290, y - 15, 360, 30, 15, '#EAF4FE', 6) + flat(1293, y - 12, n(354 * used), 24, 12, [C.yellow, C.coral, C.mint, C.blue][i]) + ring(1712, y, 24, C.mint, 6) + line(flip ? `M1723 ${y + 1}l-8 9l-15 -18` : `M1701 ${y + 1}l8 9l15 -18`, 7);
  };
  return [
    dot(1480, 878, 420, '#F2BFB0', 40),
    line('M1300 640V862M1660 640V862', 15), box(1142, 212, 676, 420, 26, C.white, 8),
    shape('M1142 288V238Q1142 212 1168 212H1792Q1818 212 1818 238V288Z', C.pale, 8), g(`translate(${flip ? 1318 : 1178} 232) scale(${flip ? -0.18 : 0.18} 0.18)`, LOGO),
    [0.34, 0.72, 0.5, 0.18].map((v, i) => row(i, v)).join(''),
    // A builder, a cook, somebody at the help desk and somebody who travels
    place(1196, 838, 0.72, STANDS, { fill: C.blue, e: 'happy', m: 'grin' },
      line('M166 236Q118 214 112 158M346 240Q382 250 378 284', 11), hand(112, 148), hand(377, 292), shape('M176 128Q176 62 238 62T300 128Z', C.yellow, 8), line('M160 128H318', 13), line('M238 64V96', 7)),
    place(1378, 838, 0.72, STANDS, { fill: '#FF8A6E', e: 'open', m: 'smile' },
      line('M166 240Q130 250 134 284M346 236Q388 234 384 196', 11), hand(135, 292), g('rotate(8 386 146)', box(362, 104, 50, 86, 12, C.deep, 7), flat(370, 114, 34, 60, 6, C.sky)), hand(384, 190),
      shape('M192 122V84C150 84 158 34 200 46C214 12 262 12 276 46C318 34 326 84 284 84V122Z', C.white, 8)),
    place(1562, 838, 0.72, STANDS, { fill: '#5FD6B4', e: 'happy', m: 'smile' },
      line('M166 240Q130 250 134 284M346 240Q382 250 378 284', 11), hand(135, 292), hand(377, 292), line('M158 190Q150 84 240 84Q332 84 354 176', 10), box(144, 180, 26, 52, 12, C.ink, 4), box(342, 180, 26, 52, 12, C.ink, 4), line('M158 232Q166 262 214 254', 7)),
    place(1744, 838, 0.72, STANDS, { fill: C.yellow, e: 'open', m: 'grin' },
      line('M166 236Q124 222 126 176M346 240Q388 252 396 280', 11), hand(126, 166), line('M380 292V254H420V292', 9), box(352, 290, 96, 92, 14, C.coral, 7), line('M352 330H448', 6), hand(400, 262))
  ].join('');
}
/** Towers far away. */
function towers({ W, land }, X) {
  const all = [[0.03, 190, 92], [0.1, 280, 74], [0.17, 160, 110], [0.27, 230, 80], [0.36, 330, 66], [0.45, 200, 104], [0.55, 270, 78], [0.64, 180, 96], [0.74, 300, 70], [0.83, 220, 100], [0.92, 340, 64], [0.985, 190, 90]];
  return all.map(([k, h, w], i) => {
    const x = X(W * k), y = land - 30 - h, fill = i % 2 ? '#5FA9EC' : '#74B8F2';
    const top = i % 3 === 0 ? blob(`M${n(x - w / 2)} ${y + 2}L${n(x + w / 2)} ${y - 46}V${y + 2}Z`, fill) : i % 3 === 1 ? line(`M${n(x)} ${y}V${y - 62}`, 9, fill) + blob(`M${n(x - w / 2)} ${y + 2}Q${n(x)} ${y - 40} ${n(x + w / 2)} ${y + 2}Z`, fill) : '';
    const windows = Array.from({ length: Math.floor(h / 46) }, (_, r) => [-0.24, 0.24].map((d) => flat(n(x + d * w - 7), y + 20 + r * 42, 14, 20, 3, '#A9D7FB')).join('')).join('');
    return top + flat(n(x - w / 2), y, w, h + 60, 4, fill) + windows;
  }).join('');
}

export function scene(name, shot, flip = false) {
  const S = SHOTS[shot], { W, H } = S, X = (x) => (flip ? W - x : x), [mx, my] = S.move, side = flip ? -1 : 1, t = 0.055;
  // He points at it and smiles.
  const c = { t, act: name === 'homenet' ? 1 : 0, u: 1.6, falling: 0, hop: 0, joy: 1, blink: false };
  const show = name === 'homenet' ? house(words(flip)) : office(flip);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` + [
    backdrop(S, X, X(1480 + mx), 790 + my, t, name === 'homenet' ? palms(S, X, t) : towers(S, X)),
    name === 'homenet' && S.mast ? g(at(X(S.mast[0]), S.mast[1], S.mast[2]), mast(0, 0, t)) : '',
    S.trees.map((q, i) => tree([X(q[0]), ...q.slice(1)], i, t)).join(''),
    g(`${flip ? `translate(${W} 0) scale(-1 1) ` : ''}translate(${mx} ${my})`, show),
    dot(X(MAN[0] + mx), MAN[1] + my + 2, 110, '#EBB3A4', 16), g(at(X(MAN[0] + mx), MAN[1] + my, MAN[2]), man(c, side))
  ].join('') + '</svg>';
}

const picture = (name, shot) => {
  const flip = shot.endsWith('-rtl'), size = SHOTS[shot.replace('-rtl', '')].size;
  return sharp(Buffer.from(scene(name, shot.replace('-rtl', ''), flip)), { density: 72 }).resize(...size, { fit: 'fill' }).flatten({ background: '#A9D7FB' });
};

const [name, shot, file] = process.argv.slice(2);
if (name) await picture(name, shot ?? 'wide').png().toFile(file ?? `${name}.png`);
else {
  mkdirSync(resolve(root, 'static/scenes'), { recursive: true });
  for (const which of ['business']) {
    for (const s of ['wide', 'wide-rtl', 'phone']) {
      const out = resolve(root, `static/scenes/${which}-${s}.webp`);
      await picture(which, s).webp({ quality: 76, effort: 6 }).toFile(out);
      console.log(out, Math.round(statSync(out).size / 1024), 'KB');
    }
  }
}
