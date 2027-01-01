/**
 * Draws the Telebey sticker pack and the shop illustrations.
 *   pnpm -C apps/telebey stickers
 * Everything is drawn here, in code. Output is committed under static/stickers and static/products.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { zipSync } from 'fflate';
import { C, arcs, bey, box, cheeks, chip, dot, eyes, flat, g, heart, letters, line, mouth, ring, shape, sim } from './draw.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The mobile menu uses the same drawings without their words.
let lettering = true;
const word = (...a) => (lettering ? letters(...a) : '');

// ── The pack ────────────────────────────────────────────────────────────────
const pack = [
  ['hello', 'Hello', 'Bey waving hello', () =>
    line('M166 236q-44 6 -50 48', 11) + line('M346 226q48 -14 54 -72', 11) + ring(402, 142, 17, C.white, 8) +
    line('M430 104q17 14 15 36M444 78q32 26 26 72', 8) + bey({ e: 'happy', m: 'grin' }) + word('Hello!', 250, 462, 82)],
  ['full-bars', 'Full bars', 'Bey next to four full signal bars', () =>
    box(284, 282, 38, 74, 9, C.mint) + box(332, 230, 38, 126, 9, C.mint) + box(380, 172, 38, 184, 9, C.mint) + box(428, 108, 38, 248, 9, C.mint) +
    line('M96 232q-34 -8 -34 -52', 11) + line('M250 236q22 4 34 -14', 11) + bey({ x: 78, y: 120, e: 'happy', m: 'smile', legs: false }) + word('Full bars', 262, 440, 88)],
  ['no-signal', 'No signal', 'Bey crying with no signal', () =>
    arcs(256, 116, [34, 66], 11) + dot(256, 104, 10) + line('M196 30L318 124', 13, C.coral) +
    line('M166 262q-34 20 -30 56M346 262q34 20 30 56', 11) + bey({ y: 142, h: 216, fill: C.grey, e: 'sad', m: 'frown', legs: false }) +
    shape('M212 238q-17 28 0 36q17 -8 0 -36Z', C.sky, 6) + shape('M294 238q-17 28 0 36q17 -8 0 -36Z', C.sky, 6) + word('No signal', 256, 444, 82)],
  ['yalla', 'Yalla', 'Bey running with a suitcase', () =>
    line('M52 196H118M34 246H104M60 296H112', 10) +
    g('rotate(9 256 230)', line('M214 330l-42 36l-22 -14M292 330l34 30l26 -20', 11), line('M330 238l44 34', 11), bey({ x: 160, y: 104, legs: false, e: 'open', m: 'grin' })) +
    box(348, 272, 104, 82, 14, C.coral) + line('M380 272v-20h40v20M374 272v82M426 272v82', 8) + word('Yalla!', 250, 464, 94, C.ink, -3)],
  ['landed', 'Landed', 'A plane landing beside Bey’s suitcase', () =>
    g('rotate(14 256 180)', shape('M84 176Q90 148 128 148H352Q418 150 432 186Q414 212 352 212H140Q96 210 84 176Z', C.white),
      shape('M108 152L84 92H124L170 148Z', C.blue), shape('M232 194L176 282H224L308 194Z', C.blue),
      dot(238, 176, 9), dot(274, 176, 9), dot(310, 176, 9), line('M372 162h30q14 8 18 16', 8)) +
    line('M92 350H420', 11) + line('M128 350h34M196 350h34M264 350h34M332 350h34', 5, C.yellow) + word('Landed', 256, 448, 90)],
  ['love', 'Love it', 'Bey hugging a big heart', () =>
    heart(402, 116, 0.62, C.coral) + heart(112, 150, 0.42, C.yellow) + bey({ y: 84, e: 'happy', m: 'smile' }) +
    heart(256, 302, 1.55) + line('M168 236q6 54 50 62M344 236q-6 54 -50 62', 11) + word('Love it', 256, 464, 78)],
  ['do-not-disturb', 'Do not disturb', 'Bey asleep under a blanket', () =>
    shape('M410 62a52 52 0 1 0 44 84a62 62 0 0 1 -44 -84Z', C.yellow) + word('z', 330, 116, 58) + word('z', 296, 78, 40) +
    box(66, 256, 380, 104, 28, C.deep) + box(84, 206, 176, 96, 30, C.white) +
    g('rotate(-90 220 230)', sim(140, 156, 150, 210, C.blue)) + eyes.shut(218, 226, 30) + mouth.oh(218, 248) + cheeks(218, 252, 50) +
    shape('M296 214H418Q446 214 446 244V330Q446 360 418 360H296Q322 288 296 214Z', C.coral) + line('M350 218q14 70 0 138M400 218q14 70 0 138', 7) +
    word('Do not disturb', 256, 436, 64)],
  ['one-percent', '1%', 'A worried battery at one percent', () =>
    box(204, 62, 104, 40, 12, C.grey) + box(152, 92, 208, 262, 34, C.white) + flat(168, 304, 176, 34, 14, C.coral) +
    eyes.sad(256, 190, 36) + mouth.wobble(254, 226) + cheeks(256, 218, 66) + shape('M382 122q-22 36 0 46q22 -10 0 -46Z', C.sky, 7) +
    line('M152 236q-42 -8 -52 -54M360 236q42 -8 52 -54', 11) + word('1%', 256, 464, 112)],
  ['call-me', 'Call me', 'A ringing phone', () =>
    line('M102 122q-36 60 0 128M66 96q-54 90 0 180M410 122q36 60 0 128M446 96q54 90 0 180', 11) +
    g('rotate(-8 256 190)', box(166, 40, 180, 310, 34, C.ink), flat(182, 64, 148, 262, 16, C.sky), eyes.open(256, 148, 30), mouth.grin(256, 174), cheeks(256, 172, 54),
      ring(218, 278, 24, C.coral, 7), ring(294, 278, 24, C.mint, 7), line('M208 278h20', 7, C.white), line('M285 279l7 7l12 -14', 7, C.white)) +
    word('Call me', 256, 458, 88)],
  ['karak', 'Karak?', 'A glass of karak tea', () =>
    line('M214 104q-20 -24 0 -46t0 -34M262 104q-20 -24 0 -46t0 -34M310 104q-20 -24 0 -46t0 -34', 10) +
    line('M348 182q66 -8 62 50q-4 52 -78 50', 13) + shape('M152 124H360L334 340Q332 356 314 356H198Q180 356 178 340Z', C.white) +
    shape('M162 168H350L332 324Q330 340 314 340H198Q182 340 180 324Z', C.tea, 0, C.tea) + shape('M152 124H360L334 340Q332 356 314 356H198Q180 356 178 340Z', 'none') +
    eyes.happy(256, 226, 32) + mouth.smile(256, 250) + cheeks(256, 250, 56) + word('Karak?', 256, 460, 92)],
  ['wifi-up', 'Wi-Fi’s up', 'A happy home router', () =>
    arcs(256, 176, [44, 84, 124], 13, C.blue) + line('M136 238V122M376 238V122', 13) + ring(136, 112, 14, C.yellow, 8) + ring(376, 112, 14, C.yellow, 8) +
    box(84, 226, 344, 122, 34, C.white) + eyes.open(228, 272, 30) + mouth.smile(228, 294) + cheeks(228, 296, 56) +
    dot(338, 288, 11, C.mint) + dot(368, 288, 11, C.mint) + dot(398, 288, 11, C.yellow) + line('M128 348v16M384 348v16', 13) + word('Wi-Fi’s up', 256, 452, 84)],
  ['five-g', '5G', 'A phone mast sending signal', () =>
    line('M174 98q-38 44 0 92M136 66q-66 76 0 156M338 98q38 44 0 92M376 66q66 76 0 156', 13, C.blue) +
    line('M256 176L188 392M256 176L324 392M220 292H292M204 340H308M220 292L308 340M292 292L204 340', 11) + ring(256, 144, 52, C.yellow) +
    eyes.open(256, 136, 20) + mouth.smile(256, 154) + flat(140, 384, 232, 100, 26, C.deep) + word('5G', 256, 466, 94, C.white)],
  ['paid', 'Paid', 'A smiling paid receipt', () =>
    shape('M146 52H366V350L338 326L311 350L283 326L256 350L229 326L201 350L174 326L146 350Z', C.white) + line('M184 100H270M184 132H238', 9, C.grey) + line('M300 100H328', 9, C.grey) +
    eyes.happy(256, 196, 34) + mouth.smile(256, 220) + cheeks(256, 222, 62) + line('M184 282H328', 7, C.grey) +
    ring(376, 300, 48, C.mint) + line('M354 302l16 17l30 -35', 13, C.white) + word('Paid!', 248, 458, 96)],
  ['habibi', 'Habibi', 'A speech bubble that says habibi', () =>
    shape('M96 112H416Q464 112 464 160V296Q464 344 416 344H244L172 416V344H96Q48 344 48 296V160Q48 112 96 112Z', C.blue) + word('Habibi', 256, 260, 118, C.white) + heart(408, 112, 0.95)],
  ['typing', 'Typing', 'A speech bubble that is typing', () =>
    shape('M136 116H376Q432 116 432 172V288Q432 344 376 344H340V410L266 344H136Q80 344 80 288V172Q80 116 136 116Z', C.yellow) + ring(172, 218, 27, C.white, 8) + ring(256, 218, 27, C.white, 8) + ring(340, 218, 27, C.white, 8) +
    dot(178, 222, 12) + dot(262, 222, 12) + dot(346, 222, 12) + line('M224 288q32 20 64 0', 9)],
  ['hot', '45 degrees', 'A sun in sunglasses at 45 degrees', () => {
    const rays = Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `M${(256 + 134 * Math.cos(a)).toFixed(1)} ${(204 + 134 * Math.sin(a)).toFixed(1)}L${(256 + 166 * Math.cos(a)).toFixed(1)} ${(204 + 166 * Math.sin(a)).toFixed(1)}`; }).join('');
    return line(rays, 20) + line(rays, 8, C.coral) + ring(256, 204, 108, C.yellow) + shape('M172 176H248V196Q246 226 212 226T172 196Z', C.ink) + shape('M264 176H340V196Q338 226 300 226T264 196Z', C.ink) +
      line('M160 178H352', 9) + line('M190 190l14 14M282 190l14 14', 6, C.white) + line('M224 254q32 26 64 0', 9) + word('45°C', 262, 470, 94);
  }]
];

/** Die-cut border: the same artwork redrawn in white with a fat stroke. */
function dieCut(art) {
  return art.replace(/<(path|rect|circle|ellipse)([^>]*?)\/>/g, (_, tag, attrs) => {
    const w = Number(attrs.match(/stroke-width="([\d.]+)"/)?.[1] ?? 0);
    const open = /fill="none"/.test(attrs);
    const clean = attrs.replace(/ (fill|stroke|stroke-width|stroke-linejoin|stroke-linecap)="[^"]*"/g, '');
    return `<${tag}${clean} fill="${open ? 'none' : '#fff'}" stroke="#fff" stroke-width="${w + 26}" stroke-linejoin="round" stroke-linecap="round"/>`;
  });
}
const svg = (inner, title, vb) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img"><title>${title}</title>${inner}</svg>\n`;

// ── Shop illustrations ──────────────────────────────────────────────────────
const products = {
  'phone-z1': [C.sky, () => g('rotate(-7 200 200)', box(74, 50, 146, 300, 30, C.deep), box(92, 68, 72, 88, 20, C.ink), ring(116, 94, 14, C.blue, 6), ring(140, 130, 14, C.blue, 6)) +
    g('rotate(6 250 200)', box(180, 50, 146, 300, 30, C.ink), flat(192, 62, 122, 276, 20, C.blue), flat(230, 74, 46, 12, 6, C.ink), word('9:41', 253, 146, 48, C.white), flat(208, 268, 90, 50, 12, C.white), dot(228, 293, 9, C.yellow), line('M246 286h36M246 301h22', 6, C.grey))],
  'data-sim': [C.yellow, () => g('rotate(-6 200 200)', sim(104, 56, 192, 288, C.blue, 26, 60), chip(136, 190, 128, 110, 7), word('50GB', 184, 148, 58, C.white))],
  'air-router': [C.mint, () => arcs(200, 156, [36, 72], 12, C.ink) + dot(200, 146, 9) + box(76, 176, 248, 158, 38, C.white) + box(104, 204, 120, 62, 14, C.ink, 0) + word('5G', 164, 252, 48, C.white) + dot(258, 224, 9, C.mint) + dot(290, 224, 9, C.mint) + line('M250 262h48', 9, C.grey) + line('M104 300h192', 7, C.grey)],
  charger: [C.coral, () => shape('M172 238H228L240 316H160Z', C.white) + shape('M112 316H288Q304 316 304 332V346H96V332Q96 316 112 316Z', C.white) + g('rotate(-10 200 150)', ring(200, 152, 98, C.white), ring(200, 152, 66, C.pale, 6), shape('M212 100L166 164H198L188 204L236 140H204Z', C.yellow, 7)) + line('M304 338q44 0 44 -40v-60', 8)],
  earbuds: [C.blue, () => box(84, 184, 232, 156, 54, C.white) + line('M84 238H316', 7) + dot(200, 270, 8, C.mint) +
    g('rotate(-12 140 120)', shape('M108 92a34 34 0 1 1 52 28V186H124V126Q108 116 108 92Z', C.white), ring(132, 90, 13, C.ink, 0)) + g('rotate(12 260 120)', shape('M292 92a34 34 0 1 0 -52 28V186H276V126Q292 116 292 92Z', C.white), ring(268, 90, 13, C.ink, 0)) + flat(92, 186, 216, 46, 40, C.pale)],
  'unlimited-sim': [C.pale, () => g('rotate(6 200 200)', sim(104, 56, 192, 288, C.coral, 26, 60), chip(136, 200, 128, 100, 7), line('M200 134C176 96 134 104 134 134S176 172 200 134S266 104 266 134S224 172 200 134Z', 15, C.white))],
  'plan-sim': [C.sky, () => g('rotate(-6 200 200)', sim(104, 56, 192, 288, C.blue, 26, 60), chip(136, 196, 128, 104, 7), word('5G', 180, 160, 82, C.white))]
};

const out = (p) => resolve(root, 'static', p);
for (const d of ['stickers/menu', 'stickers/png', 'stickers/webp', 'products']) mkdirSync(out(d), { recursive: true });

const zip = {};
const meta = [];
await Promise.all(pack.map(async ([id, name, alt, draw]) => {
  const art = draw();
  // Artwork is drawn on a 512 grid; the margin keeps the die-cut border inside the frame.
  const markup = svg(dieCut(art) + art, alt, '-14 -14 540 540');
  writeFileSync(out(`stickers/${id}.svg`), markup);
  const png = await sharp(Buffer.from(markup), { density: 192 }).resize(512, 512).png({ compressionLevel: 9, palette: true }).toBuffer();
  const webp = await sharp(Buffer.from(markup), { density: 192 }).resize(512, 512).webp({ quality: 88 }).toBuffer();
  if (webp.length > 100_000) throw new Error(`${id}.webp is over WhatsApp's 100 KB limit`);
  writeFileSync(out(`stickers/png/${id}.png`), png);
  writeFileSync(out(`stickers/webp/${id}.webp`), webp);
  zip[`telebey-stickers/webp/${id}.webp`] = new Uint8Array(webp);
  zip[`telebey-stickers/png/${id}.png`] = new Uint8Array(png);
}));
for (const [id, name, alt] of pack) meta.push({ id, name, alt });
const files = Object.fromEntries(Object.keys(zip).sort().map((k) => [k, zip[k]]));
writeFileSync(out('stickers/telebey-stickers.zip'), zipSync(files, { level: 0, mtime: new Date('2026-01-01T00:00:00') }));
for (const [id, [bg, draw]] of Object.entries(products)) {
  const markup = svg(`<rect width="400" height="400" fill="${bg}"/>${draw()}`, id, '0 0 400 400');
  writeFileSync(out(`products/${id}.svg`), markup);
  // The iPhone app can't show SVG.
  await sharp(Buffer.from(markup), { density: 144 }).resize(800, 800).png({ compressionLevel: 9, palette: true }).toFile(out(`products/${id}.png`));
}

// Mobile menu: letter-free versions of pack stickers for each link.
lettering = false;
const MENU_LINKS = ['full-bars', 'call-me', 'hello', 'wifi-up', 'paid', 'typing', 'love', 'yalla'];
for (const [id, , alt, draw] of pack.filter(([id]) => MENU_LINKS.includes(id))) {
  const art = draw();
  writeFileSync(out(`stickers/menu/${id}.svg`), svg(dieCut(art) + art, alt, '26 -14 460 430'));
}

writeFileSync(resolve(root, 'src/lib/data/stickers.ts'),
  `// Generated by scripts/build-stickers.mjs. Edit the drawing script, not this file.\nexport interface Sticker {\n  id: string;\n  name: string;\n  alt: string;\n}\n\nexport const STICKERS: Sticker[] = ${JSON.stringify(meta, null, 2)};\n`);
console.log(`${pack.length} stickers, ${Object.keys(products).length} product illustrations`);
