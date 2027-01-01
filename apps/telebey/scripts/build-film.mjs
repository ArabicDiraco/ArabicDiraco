/**
 * Draws the ad behind the card at the top of the home page: every three seconds a new deal lands in the Telebey park.
 *   pnpm -C apps/telebey film                         writes static/film/*.mp4 and *.webp (needs ffmpeg)
 *   node scripts/build-film.mjs phone 4.5 out.png     draws one moment, in seconds
 * The deals themselves are not in the film. The site puts them on the stage (DealFilm.svelte), so prices are always the real ones.
 * Everything moves in whole rounds, so the film starts again without a jump.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { C, bey, box, dot, flat, g, letters, line, ring, shape, sim } from './draw.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SECONDS = 12, FPS = 30, SKY = '#A9D7FB';
/** A deal stays three seconds. The film starts halfway a deal, with everybody standing still. */
const ACT = 3, START = 1.6, LANDS = 0.45;

/** Where everybody stands: x, y of the feet, size. The site knows the stage of each shot too. */
export const SHOTS = {
  wide: { W: 1920, H: 1080, size: [1920, 1080], land: 690, stage: [1350, 790], man: [952, 856, 0.98], bey: [1738, 866, 0.96], mast: [560, 190, 1], carousel: [1788, 690, 0.68],
    trees: [[120, 830, 1.1, 'MINT'], [330, 790, 0.92, 'GOLD'], [1020, 740, 0.62, 'GOLD'], [1560, 742, 0.7, 'LEAF']], clouds: [[280, 150, 1], [1700, 168, 0.9]] },
  phone: { W: 1200, H: 930, size: [1104, 856], land: 596, stage: [600, 684], man: [196, 802, 0.93], bey: [1008, 808, 0.96], mast: [336, 134, 0.62], carousel: [1046, 604, 0.68],
    trees: [[40, 700, 0.92, 'MINT'], [836, 640, 0.6, 'GOLD'], [1196, 690, 0.86, 'LEAF']], clouds: [[140, 110, 0.72], [990, 122, 0.62]] }
};

// ── Time ────────────────────────────────────────────────────────────────────
const TAU = Math.PI * 2;
const wave = (t, rounds, phase = 0) => Math.sin(TAU * (rounds * t + phase));
const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);
const mix = (a, b, k) => a + (b - a) * k;
const mixAt = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
/** 0, up to 1 between a and b, back to 0 between c and d (seconds on the clock s). */
const hold = (s, a, b, c, d) => ease(clamp((s - a) / (b - a))) * (1 - ease(clamp((s - c) / (d - c))));
export const n = (v) => Math.round(v * 100) / 100;
export const at = (x, y, sx = 1, sy = sx, r = 0) => `translate(${n(x)} ${n(y)})${r ? ` rotate(${n(r)})` : ''}${sx === 1 && sy === 1 ? '' : ` scale(${n(sx * 1000) / 1000} ${n(sy * 1000) / 1000})`}`;
export const blob = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
let ids = 0;
const clip = (inside, ...what) => {
  const id = `c${ids++}`;
  return `<clipPath id="${id}">${inside}</clipPath><g clip-path="url(#${id})">${what.join('')}</g>`;
};

// ── People ──────────────────────────────────────────────────────────────────
const SKIN = '#E3A77A', TAN = '#C98A5C', HAIR = '#22355C';
/** A soft arm or leg from a to c, bent through b. */
function limb(a, b, c, w, fill, o = 7, end = 1) {
  const q = [2 * b[0] - (a[0] + c[0]) / 2, 2 * b[1] - (a[1] + c[1]) / 2];
  const m = mixAt(a, q, end), e = mixAt(m, mixAt(q, c, end), end);
  const d = `M${n(a[0])} ${n(a[1])}Q${n(m[0])} ${n(m[1])} ${n(e[0])} ${n(e[1])}`;
  return line(d, w + 2 * o) + line(d, w, fill);
}
function phone(x, y, r, s, turn, side = 1) {
  const k = Math.cos(Math.PI * turn);
  return g(at(x, y, s * Math.max(0.08, Math.abs(k)), s, r), box(-29, -102, 58, 106, 13, k > 0 ? C.deep : C.ink, 6),
    k > 0 ? ring(-11, -82, 8, C.sky, 5) + ring(9, -82, 8, C.sky, 5)
      : flat(-21, -93, 42, 88, 7, C.yellow) + g(`scale(${side} 1)`, letters('5G', 0, -62, 30), [0, 1, 2, 3].map((i) => flat(-16 + i * 8.6, -28 - i * 7, 6, 10 + i * 7, 2, C.ink)).join('')));
}
/** The man with the phone. Feet at 0,0. He looks up when a deal comes down, shows it, and holds up his phone every other time. */
export function man(c, side) {
  const { t, u, act } = c, up = c.falling, odd = act % 2;
  const show = odd * hold(u, 0.9, 1.5, 2.3, 2.75), give = (1 - odd) * hold(u, 0.55, 1.05, 2.3, 2.75), hi = odd * hold(u, 1, 1.45, 2.2, 2.65);
  const breath = wave(t, 4) * 1.6, jump = c.hop * 16;
  const y = (v) => n(v + breath);
  const sway = Math.sin((u - 1.45) * TAU * 1.7) * hi;
  const elbowA = mixAt([-116, -330], [-134, -372], show), handA = mixAt([-118, -366], [-142, -446], show);
  const elbowB = mixAt(mixAt([102, -336], [126, -372], hi), [118, -346], give), handB = mixAt(mixAt([92, -258], [134 + sway * 22, -466 + Math.abs(sway) * 5], hi), [172, -392 + wave(t, 12) * 4 * give], give);
  const fx = 7 * give - 2 * show + 5 * up, fy = -9 * up, tilt = 4 * give + 2 * hi - 3 * show + wave(t, 2) * 0.6;
  const eye = (x) => c.blink ? line(`M${n(x - 9)} ${n(-51 + fy)}q9 7 18 0`, 5.5) : dot(n(x), n(-52 + fy), 6, C.ink, 8) + dot(n(x + 2), n(-55 + fy), 2, C.white);
  const head = g(at(0, -452 + breath, 1, 1, tilt),
    ring(-46, -50, 12, SKIN, 6), ring(46, -50, 12, SKIN, 6),
    shape('M-45 -66C-46 -114 46 -114 45 -66L43 -40C41 -12 20 5 0 5C-20 5 -41 -12 -43 -40Z', SKIN, 7),
    dot(n(-31 + fx * 0.5), n(-34 + fy), 9, '#F08A66', 5.5), dot(n(31 + fx * 0.5), n(-34 + fy), 9, '#F08A66', 5.5),
    eye(-18 + fx), eye(18 + fx),
    line(`M${n(-28 + fx)} ${n(-70 + fy * 0.7 - c.joy * 3)}q8 -6 17 -2M${n(11 + fx)} ${n(-72 + fy * 0.7 - c.joy * 3)}q9 -4 17 2`, 5.5, HAIR),
    line(`M${n(fx * 1.3)} ${n(-44 + fy)}q-6 9 2 11`, 4.5, TAN),
    up > 0.5 ? dot(n(fx), -19, 6, C.ink, 7.5) : shape(`M${n(-16 + fx)} -23H${n(16 + fx)}Q${n(13 + fx)} -3 ${n(fx)} -3T${n(-16 + fx)} -23Z`, C.white, 5),
    shape('M-48 -46C-62 -92 -50 -128 -14 -128C-2 -146 62 -134 55 -78Q54 -60 48 -46C47 -60 43 -72 36 -80C18 -72 -12 -78 -26 -90C-34 -80 -44 -66 -48 -46Z', HAIR, 7));
  const thumb = `M${n(handA[0] + 11)} ${n(handA[1] + 9)}L${n(handA[0] + 17)} ${n(handA[1] - 12)}`;
  return g(`translate(0 ${n(-jump)}) scale(${side} 1)`,
    shape('M-66 0Q-68 -26 -44 -28L-16 -28Q-10 -12 -12 0Z', C.white, 7) + shape('M66 0Q68 -26 44 -28L16 -28Q10 -12 12 0Z', C.white, 7) + line('M-62 -3H-15M62 -3H15', 6, C.coral),
    shape('M-64 -262H64L62 -26H17L4 -204H-4L-17 -26H-62Z', '#2F558F', 7) + line('M-61 -44H-18M61 -44H18', 5, '#1F3C6B'),
    shape('M-17 -474V-436Q0 -424 17 -436V-474Z', TAN, 7),
    shape(`M-29 ${y(-446)}C-56 ${y(-440)} -76 ${y(-436)} -84 ${y(-416)}L-68 -352L-71 -250Q0 -236 71 -250L68 -352L84 ${y(-416)}C76 ${y(-436)} 56 ${y(-440)} 29 ${y(-446)}Q0 ${y(-424)} -29 ${y(-446)}Z`, C.white, 7),
    blob(`M44 -430Q56 -340 48 -250L68 -254L65 -352L78 ${y(-412)}Q62 -432 44 -430Z`, '#DCEAF7'),
    g(`translate(${-52 * side} ${y(-392)}) scale(${0.133 * side} 0.133)`, LOGO),
    arm([70, y(-418)], elbowB, handB) + hand(handB, Math.max(hi, give), sway * 14 + give * 62),
    head,
    arm([-70, y(-418)], elbowA, handA) + phone(handA[0] + 2, handA[1] + 16, mix(-9, -7, show), mix(1, 1.16, show), show, side),
    line(thumb, 21) + dot(n(handA[0]), n(handA[1] + 11), 20, C.ink, 17) + dot(n(handA[0]), n(handA[1] + 11), 13.5, SKIN, 10.5) + line(thumb, 9, SKIN));
}
const arm = (a, b, c) => limb(a, b, c, 28, SKIN) + limb(a, b, c, 40, C.white, 7, 0.33);
function hand([x, y], open, r) {
  if (open < 0.4) return ring(n(x), n(y), 17, SKIN, 7);
  const f = 'M-12 -14L-17 -34M-4 -18L-6 -41M5 -18L6 -40M13 -13L18 -32M-15 2L-31 -8';
  return g(at(x, y, 1, 1, r), line(f, 23), ring(0, 0, 19, SKIN, 7), line(f, 10, SKIN), dot(0, 0, 15, SKIN));
}

export const LOGO = readFileSync(resolve(root, 'static/brand/telebey-logo.svg'), 'utf8').replace(/<\?xml[^>]*>|<\/?svg[^>]*>|<title>.*?<\/title>/g, '');

// ── The park ────────────────────────────────────────────────────────────────
const crown = (list, tones, sway = 0, px = 0, py = 0) => {
  const [dark, base, light] = tones;
  const c = (k, dx, dy, fill) => list.map(([x, y, r]) => `<circle cx="${n(x + r * dx)}" cy="${n(y + r * dy)}" r="${n(r * k)}" fill="${fill}"/>`).join('');
  return `<g transform="rotate(${n(sway)} ${px} ${py})">${c(1, 0, 0, dark)}${clip(list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join(''), c(0.9, -0.16, -0.18, base), list.slice(0, 4).map(([x, y, r]) => line(`M${n(x - r * 0.72)} ${n(y - r * 0.08)}Q${n(x - r * 0.68)} ${n(y - r * 0.6)} ${n(x - r * 0.2)} ${n(y - r * 0.72)}`, r * 0.13, light)).join(''))}</g>`;
};
const MINT = ['#1F9A7A', '#36BE98', '#6FDDC0'], GOLD = ['#EDA91A', '#FFC72C', '#FFDD7A'], LEAF = ['#178066', '#2AA583', '#56CDAC'];

export function palm(x, y, h, s, fill, sway) {
  const top = [x + h * 0.08, y - h];
  const frond = (a, k) => g(at(top[0], top[1], s * k, s, a), blob('M0 0C24 -34 70 -40 104 -6C70 -20 34 -14 0 0Z', fill));
  return `<path d="M${x} ${y}Q${n(x - h * 0.05)} ${n(y - h * 0.5)} ${n(top[0])} ${n(top[1])}" stroke="${fill}" stroke-width="${n(11 * s)}" fill="none" stroke-linecap="round"/>` +
    [-62, -28, 8, 40].map((a) => frond(a + sway, 1)).join('') + [62, 28, -8, -40].map((a) => frond(a + sway, -1)).join('');
}

/** The 5G mast from the stickers, sending waves. */
export function mast(x, y, t) {
  const beam = [0, 1, 2].map((i) => {
    const k = (t * 6 + i / 3) % 1, r = 92 + k * 92, fade = Math.min(1, k * 5) * (1 - ease(clamp((k - 0.45) / 0.55)));
    const p = (side) => `M${n(side * r * 0.72)} ${n(-r * 0.62)}A${n(r)} ${n(r)} 0 0 ${side > 0 ? 1 : 0} ${n(side * r * 0.72)} ${n(r * 0.62)}`;
    return `<g opacity="${n(fade)}">${line(p(1) + p(-1), 13, C.white)}</g>`;
  }).join('');
  const legs = 'M-6 52L-74 470M6 52L74 470', cross = 'M-18 130H18M-31 210H31M-44 290H44M-57 370H57M-18 130L31 210M18 130L-31 210M-31 210L44 290M31 210L-44 290M-44 290L57 370M44 290L-57 370M-57 370L74 470M57 370L-74 470';
  return g(at(x, y), beam, line(legs + cross, 10),
    [-1, 1].map((d) => box(d > 0 ? 62 : -84, 96, 22, 76, 8, C.white, 6) + line(`M${d * 62} 134H${d * 44}`, 7)).join(''), box(-52, 96, 104, 76, 14, C.deep, 7), letters('5G', 0, 156, 62, C.white),
    ring(0, 0, 60, C.yellow, 9), dot(-20, -8, 7, C.ink, 9.5), dot(20, -8, 7, C.ink, 9.5), dot(-18, -11, 2.4, C.white), dot(22, -11, 2.4, C.white), line('M-16 14q16 16 32 0', 7), dot(-37, 10, 9, C.coral, 6), dot(37, 10, 9, C.coral, 6));
}

export const mini = (x, y, s, fill) => g(at(x, y, s), sim(-27, -34, 54, 68, fill, 11, 17, 6), dot(-10, -5, 3.6, C.ink, 5), dot(10, -5, 3.6, C.ink, 5), line('M-7 7q7 7 14 0', 4.5), dot(-17, 4, 4, C.coral, 2.6), dot(17, 4, 4, C.coral, 2.6));

/** A carousel of SIM cards. x is the middle, y the floor. It makes half a round per film: seats and stripes are the same on both halves. */
function carousel(x, y, t) {
  const round = t / 2;
  const top = y - 268, rx = 184, ry = 26, tip = top - 104;
  const rim = (a, k = 1) => [x + rx * k * Math.sin(a), top + ry * k * Math.cos(a)];
  const front = (count, draw) => Array.from({ length: count }, (_, i) => {
    let a = (TAU * (i / count + round)) % TAU, b = a + TAU / count;
    if (a > Math.PI) { a -= TAU; b -= TAU; }
    const from = Math.max(a, -Math.PI / 2), to = Math.min(b, Math.PI / 2);
    return to - from > 0.001 ? draw(i, from, to) : '';
  }).join('');
  const arc = (from, to, f = rim) => Array.from({ length: 6 }, (_, i) => f(mix(from, to, i / 5)).map(n).join(' ')).join('L');
  const riders = Array.from({ length: 8 }, (_, i) => {
    const a = TAU * (i / 8 + round), z = Math.cos(a), px = x + 126 * Math.sin(a), floor = y - 6 + 20 * z;
    const up = Math.sin(TAU * (3 * t + i * 0.25)) * 11, s = 0.92 + 0.12 * z;
    return { z, art: line(`M${n(px)} ${n(top)}V${n(floor)}`, 11) + line(`M${n(px)} ${n(top)}V${n(floor)}`, 4, C.white) + mini(px, floor - 92 + up, s, [C.yellow, '#FF8A6E', '#5FD6B4', '#4FAEF7'][i % 4]) };
  });
  const side = (z) => riders.filter((r) => (z > 0 ? r.z >= 0 : r.z < 0)).sort((a, b) => a.z - b.z).map((r) => r.art).join('');
  const shift = (t * 4 % 1) * 46;
  return shape(`M${x - 176} ${y}V${y + 22}A176 36 0 0 0 ${x + 176} ${y + 22}V${y}Z`, C.coral, 7) +
    front(20, (i, a, b) => i % 2 ? '' : blob(`M${arc(a, b, (q) => [x + 173 * Math.sin(q), y + 1 + 34 * Math.cos(q)])}L${arc(b, a, (q) => [x + 173 * Math.sin(q), y + 20 + 34 * Math.cos(q)])}Z`, C.white)) +
    `<ellipse cx="${x}" cy="${y}" rx="176" ry="34" fill="#FFF1C4" stroke="${C.ink}" stroke-width="7"/>` +
    side(-1) + clip(`<rect x="${x - 17}" y="${top}" width="34" height="${y - top + 4}"/>`, flat(x - 17, top, 34, y - top + 4, 0, C.white),
      Array.from({ length: 9 }, (_, i) => blob(`M${x - 20} ${n(top - 40 + i * 46 + shift)}l40 -24v22l-40 24Z`, C.blue)).join('')) + line(`M${x - 17} ${top}V${y + 3}M${x + 17} ${top}V${y + 3}`, 7) +
    side(1) +
    front(20, (i, a, b) => shape(`M${arc(a, b)}V${n(rim(b)[1] + 14)}Q${n((rim(a)[0] + rim(b)[0]) / 2)} ${n(rim(a)[1] + 38)} ${n(rim(a)[0])} ${n(rim(a)[1] + 14)}Z`, i % 2 ? C.yellow : C.white, 5)) +
    front(16, (i, a, b) => shape(`M${x} ${tip}L${arc(a, b)}Z`, i % 2 ? C.white : C.coral, 5)) +
    line(`M${x} ${tip}L${x - rx} ${top}A${rx} ${ry} 0 0 0 ${x + rx} ${top}Z`, 7) + ring(x, tip - 8, 13, C.yellow, 7);
}

/** The round stage where the deals land, with bulbs that take turns. */
function stage(x, y, t) {
  const rx = 300, ry = 50, lit = Math.floor(t * 24 + 1e-6) % 2;
  const bulbs = Array.from({ length: 15 }, (_, i) => {
    const a = mix(-1.36, 1.36, i / 14), on = i % 2 === lit;
    return dot(n(x + rx * Math.sin(a)), n(y + 21 + ry * Math.cos(a)), 9, on ? '#FFF6D6' : C.yellow) + (on ? '' : dot(n(x + rx * Math.sin(a) - 2), n(y + 18 + ry * Math.cos(a)), 3, '#FFE9A8'));
  }).join('');
  return dot(x, y + 48, 344, '#F2BFB0', 58) + shape(`M${x - rx} ${y}V${y + 42}A${rx} ${ry} 0 0 0 ${x + rx} ${y + 42}V${y}Z`, C.coral, 8) + bulbs +
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C.white}" stroke="${C.ink}" stroke-width="8"/>` + `<ellipse cx="${x}" cy="${y}" rx="${rx - 34}" ry="${ry - 10}" fill="none" stroke="#DCEAF7" stroke-width="6"/>`;
}

/** Slow rays behind the stage. */
const rays = (x, y, r, t) => Array.from({ length: 16 }, (_, i) => {
  const a = TAU * ((i + t * 2) / 16), b = a + TAU / 32;
  return blob(`M${x} ${y}L${n(x + r * Math.cos(a))} ${n(y + r * Math.sin(a))}L${n(x + r * Math.cos(b))} ${n(y + r * Math.sin(b))}Z`, '#B9E0FD');
}).join('');

const chance = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Paper that flies up behind each deal when it lands, and flutters down. */
function confetti(x, y, c) {
  let art = '';
  for (let act = 0; act < SECONDS / ACT; act++) {
    const v = (c.sec - act * ACT - LANDS + SECONDS * 2) % SECONDS;
    if (v > 3.4) continue;
    for (let i = 0; i < 38; i++) {
      const q = i + act * 38, a = mix(-2.75, -0.39, chance(q, 1)), speed = mix(700, 1750, chance(q, 2)), slow = (1 - Math.exp(-2.6 * v)) / 2.6;
      const px = x + Math.cos(a) * speed * 0.8 * slow + Math.sin(v * 3 + q) * 16 * clamp(v), py = y + Math.sin(a) * speed * slow + mix(210, 330, chance(q, 3)) * (v - slow) * 1.15;
      const fade = clamp(v / 0.08) * (1 - clamp((v - 2.9) / 0.5));
      const fill = [C.yellow, C.coral, '#5FD6B4', C.white, C.blue][q % 5], size = mix(10, 16, chance(q, 4));
      art += `<g opacity="${n(fade)}" transform="${at(px, py, 1, Math.max(0.15, Math.abs(Math.cos(v * mix(3, 6, chance(q, 5)) + q))), q * 47 + v * mix(-110, 110, chance(q, 6)))}">${q % 3 ? flat(n(-size * 0.62), n(-size), n(size * 1.24), n(size * 2), 2, fill) : dot(0, 0, n(size * 0.8), fill)}</g>`;
    }
  }
  return art;
}
/** Little puffs on both sides when a deal hits the stage. */
const puffs = (x, y, v) => v < 0 || v > 0.55 ? '' : [-1, 1].map((d) => [0, 1, 2].map((i) => {
  const k = ease(clamp(v / 0.55));
  return `<g opacity="${n(1 - k ** 3)}">${dot(n(x + d * (190 + k * (70 + i * 34))), n(y + 6 - i * 13 - k * 26), n((26 - i * 5) * (0.5 + k * 0.7)), C.white)}</g>`;
}).join('')).join('');

function leaves(t, W, H, land) {
  return Array.from({ length: 12 }, (_, i) => {
    const k = (t + ((i * 0.6180339) % 1)) % 1, fall = clamp(k / 0.55), left = i % 2, floor = mix(land + 90, H - 40, chance(i, 9));
    const x = (left ? mix(0.03, 0.24, chance(i, 7)) : mix(0.8, 0.98, chance(i, 7))) * W + fall * 90 * (left ? 1 : -1) + Math.sin(fall * 13 + i) * 26 * (1 - fall * 0.6), y = mix(land - 190, floor, fall);
    const spin = Math.sin(fall * 11 + i * 2) * 70 + 30, o = clamp(k / 0.05) * (1 - clamp((k - 0.9) / 0.1));
    return `<g opacity="${n(o)}">${g(at(x, y, 1, fall < 1 ? 0.55 + 0.45 * Math.abs(Math.cos(fall * 9 + i)) : 0.6, spin), blob('M0 -15C12 -8 12 7 0 17C-12 7 -12 -8 0 -15Z', i % 4 ? '#FFC72C' : '#36BE98'), line('M0 -8V20', 2.4, i % 4 ? '#C98900' : '#178066'))}</g>`;
  }).join('');
}

const cloud = (x, y, s) => g(at(x, y, s), blob('M-118 34C-156 34 -160 -14 -118 -18C-114 -58 -58 -72 -34 -40C-14 -84 58 -80 66 -30C108 -40 138 -2 122 22Q116 34 100 34Z', C.white));
const CROWNS = {
  MINT: [[0, -360, 118], [-90, -310, 84], [94, -300, 88], [-30, -440, 84], [46, -410, 76], [-110, -250, 58], [44, -240, 66]],
  GOLD: [[0, -290, 96], [-80, -242, 70], [80, -238, 72], [-24, -350, 62], [40, -346, 58], [10, -200, 58]],
  LEAF: [[0, -350, 108], [-90, -300, 78], [90, -300, 86], [-30, -430, 76], [40, -430, 74], [0, -250, 70]]
};
export const tree = ([x, y, s, kind], i, t) => g(at(x, y, s), line('M0 0C6 -90 -4 -170 2 -250M2 -110L52 -190M2 -150L-46 -210', 24, '#2A4A7C'), crown(CROWNS[kind], { MINT, GOLD, LEAF }[kind], wave(t, 2, i * 0.21) * 0.8, 0, -40));

/** Sky, sun, hills and sand. `skyline` stands between the hills and the bushes. */
export function backdrop({ W, H, land, clouds }, X, sx, sy, t, skyline) {
  const bushes = Array.from({ length: Math.ceil(W / 140) + 1 }, (_, i) => [i * 140, land - 34 + (i % 2) * 14, 74 + ((i * 29) % 14)]);
  return [
    flat(0, 0, W, H, 0, SKY), rays(sx, sy - 330, 1500, t), dot(sx, sy - 330, 330, '#C9E7FE'), dot(sx, sy - 330, 274, '#FFDE80'),
    clouds.map(([x, y, s], i) => cloud(X(x) + wave(t, 1, i * 0.3) * 15, y, s)).join(''),
    g(at(0, land - 690, W / 1920, 1), blob('M0 560C120 500 210 520 300 540C400 470 520 480 600 540C700 500 790 500 880 550C980 500 1080 510 1160 550C1260 480 1380 490 1460 540C1560 490 1700 480 1780 530C1840 505 1890 510 1920 520V760H0Z', '#8CC6F6')),
    skyline, crown(bushes, ['#2F7FD0', '#4793E0', '#4793E0']),
    blob(`M0 ${land + 8}Q${W / 2} ${land - 14} ${W} ${land + 8}V${H}H0Z`, '#FFE0D8'),
    dot(X(W * 0.1), land + 96, W * 0.2, '#B5EBD9', 54), dot(X(W * 0.95), land + 70, W * 0.17, '#B5EBD9', 46),
    dot(sx, sy + 74, 640, '#FFF1C4', 142)
  ].join('');
}
/** Palm trees far away. */
export const palms = ({ W, land }, X, t) => Array.from({ length: Math.round(W / 280) }, (_, i) => palm(X((i + 0.45) * 280 + (i % 2) * 40), land - 40, 200 + ((i * 37) % 60), 0.92, '#5FA9EC', wave(t, 2, i * 0.17) * 1.8)).join('');

/** One moment of a shot. With flip, everybody changes sides: the Arabic page has its card on the right. */
export function scene(seconds, shot = 'wide', flip = false) {
  ids = 0;
  const S = SHOTS[shot], { W, H, land } = S;
  const sec = (((seconds + START) % SECONDS) + SECONDS) % SECONDS, t = sec / SECONDS, act = Math.floor(sec / ACT + 1e-9), u = sec - act * ACT;
  const c = {
    t, sec, act, u,
    falling: Math.max(hold(u, 2.72, 2.95, 9, 10), 1 - ease(clamp((u - LANDS) / 0.12))),
    hop: u > LANDS && u < LANDS + 0.42 ? Math.sin((Math.PI * (u - LANDS)) / 0.42) : 0,
    joy: hold(u, LANDS, 0.7, 2.4, 2.8),
    blink: [1.05, 2.5].some((b) => Math.abs(u - b) < 0.06)
  };
  const X = (x) => (flip ? W - x : x), side = flip ? -1 : 1, place = ([x, y, s], ...art) => g(at(X(x), y, s), ...art);
  const [sx, sy] = [X(S.stage[0]), S.stage[1]];
  // Bey claps in one deal and jumps in the next.
  const jumps = act % 2 ? [0.95, 1.55] : [], leap = jumps.reduce((v, a) => (u > a && u < a + 0.52 ? Math.sin((Math.PI * (u - a)) / 0.52) : v), c.hop * 0.4);
  const land2 = [...jumps.map((a) => a + 0.52), LANDS + 0.42].reduce((v, a) => { const q = Math.abs(u - a) / 0.11; return q < 1 ? Math.max(v, 1 - q) : v; }, 0);
  const wag = Math.sin(u * TAU * 1.9) * 13 * c.joy, up = act % 2 ? 1 : 0.75;
  const hands = [n(mix(116, 104 - wag, c.joy)), n(mix(284, 158, c.joy * up)), n(mix(396, 408 + wag, c.joy)), n(mix(286, 146, c.joy * up))];
  const trees = S.trees.map((q, i) => tree([X(q[0]), ...q.slice(1)], i, t));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` + [
    backdrop(S, X, sx, sy, t, palms(S, X, t)),
    place(S.mast, mast(0, 0, t)), trees.join(''),
    place(S.carousel, dot(0, 30, 214, '#F2BFB0', 38), carousel(0, 0, t)),
    leaves(t, W, H, land), stage(sx, sy, t), confetti(sx, sy - 260, c), puffs(sx, sy, u - LANDS),
    dot(X(S.man[0]), S.man[1] + 2, (112 - c.hop * 10) * S.man[2], '#EBB3A4', 16), place(S.man, man(c, side)),
    dot(X(S.bey[0]), S.bey[1] + 4, 90 - leap * 30, '#EBB3A4', 14 - leap * 5),
    g(at(X(S.bey[0]), S.bey[1] - leap * 74, S.bey[2] * (1 + land2 * 0.07 - leap * 0.03), S.bey[2] * (1 - land2 * 0.09 + leap * 0.04)), g('translate(-256 -384)',
      line('M224 346v38h-18M288 346v38h18', 11),
      line(`M166 236Q${n(mix(122, 108, c.joy))} ${n(mix(242, 226, c.joy))} ${hands[0]} ${hands[1]}`, 11), line(`M346 226Q${n(mix(390, 402, c.joy))} ${n(mix(236, 212, c.joy))} ${hands[2]} ${hands[3]}`, 11),
      ring(hands[0], hands[1], 16, C.white, 8), ring(hands[2], hands[3], 16, C.white, 8),
      bey({ e: c.joy > 0.5 ? 'happy' : 'open', m: c.falling > 0.5 ? 'oh' : c.joy > 0.5 ? 'grin' : 'smile', legs: false })))
  ].join('') + '</svg>';
}

// ── Output ──────────────────────────────────────────────────────────────────
const frame = (sec, shot, flip) => sharp(Buffer.from(scene(sec, shot, flip)), { density: 72 }).resize(...SHOTS[shot].size, { fit: 'fill' }).flatten({ background: SKY });

async function film(shot, flip) {
  const [W, H] = SHOTS[shot].size, name = resolve(root, 'static/film', shot + (flip ? '-rtl' : ''));
  // The picture people see until the film is there, and instead of it when they want less movement or less data.
  await frame(0, shot, flip).webp({ quality: 76, effort: 6 }).toFile(`${name}.webp`);
  const ffmpeg = spawn(process.env.FFMPEG ?? 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation', '-crf', '30',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', `${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok, no) => ffmpeg.on('error', no).on('close', (code) => (code ? no(new Error(`ffmpeg stopped with ${code}`)) : ok())));
  const next = [];
  for (let i = 0; i < SECONDS * FPS; i++) {
    next.push(frame(i / FPS, shot, flip).removeAlpha().raw().toBuffer());
    if (next.length < 8 && i < SECONDS * FPS - 1) continue;
    for (const pixels of await Promise.all(next.splice(0))) if (!ffmpeg.stdin.write(pixels)) await new Promise((ok) => ffmpeg.stdin.once('drain', ok));
  }
  ffmpeg.stdin.end();
  await done;
  console.log(`${name}.mp4 ${Math.round(statSync(`${name}.mp4`).size / 1024)} KB, still ${Math.round(statSync(`${name}.webp`).size / 1024)} KB`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [shot, moment, file] = process.argv.slice(2);
  if (moment) await frame(Number(moment), shot.replace('-rtl', ''), shot.endsWith('-rtl')).png().toFile(file ?? `${shot}.png`);
  else {
    mkdirSync(resolve(root, 'static/film'), { recursive: true });
    for (const which of shot ? [shot] : ['phone', 'wide', 'wide-rtl']) await film(which.replace('-rtl', ''), which.endsWith('-rtl'));
  }
}
