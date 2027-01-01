/**
 * Our ad for social media, in every size and in both languages, and its pieces for the same ad on the home page (Offer.svelte).
 *   pnpm -C apps/telebey ads        reads ads/ and writes ads/telebey-*.jpg, static/photos/offer-*.webp and static/app/offer*.webp
 *
 * The price and the days below have to be the ones of the UAE plan on the site. ads/person.png is somebody from photos/sofa.jpg, cut
 * out. The pictures are taken with a browser: it needs Playwright, which is not a part of the site (npm i -g playwright).
 */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const PLAN = { gb: '10GB', price: '$14', days: 30 };
const COPY = {
  en: { dir: 'ltr', big: 'Internet in the UAE', label: 'without a surprise bill', days: `for ${PLAN.days} days`, facts: ['telebey.com', 'eSIM by QR code', 'No contract'] },
  ar: { dir: 'rtl', big: 'إنترنت في الإمارات', label: 'بلا فاتورة مفاجئة', days: `لمدة ${PLAN.days} يومًا`, facts: ['telebey.com', 'eSIM برمز QR', 'بلا عقد'] }
};
// Everything in dots. On the Arabic one left and right change places.
const SIZES = {
  square: { w: 1080, h: 1080, big: 90, mid: 74, logo: 46, say: 116, pw: 446, px: 40, py: 352, foot: 112, small: 30, ww: 700, wx: 6, starw: 236, sx: 40, sy: 396, globe: 900, tdown: 112, tup: 60 },
  portrait: { w: 1080, h: 1350, big: 98, mid: 80, logo: 50, say: 146, pw: 520, px: 34, py: 420, foot: 116, small: 31, ww: 730, wx: -84, starw: 262, sx: 26, sy: 452, globe: 1100, tdown: 120, tup: 80 },
  story: { w: 1080, h: 1920, big: 110, mid: 90, logo: 58, say: 258, pw: 562, px: 28, py: 552, foot: 286, small: 36, ww: 800, wx: -176, starw: 330, sx: 60, sy: 590, globe: 1300, tdown: 130, tup: 160 },
  wide: { w: 1200, h: 628, big: 66, mid: 54, logo: 38, say: 146, sayx: 56, saye: 520, align: 'start', pw: 322, px: 40, py: 40, foot: 78, small: 25, ww: 500, wx: 446, starw: 176, sx: 230, sy: 338, globe: 700, tdown: 96, tup: 0 }
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => resolve(root, ...p);
const saved = async (picture, file) => { await picture.toFile(at(file)); console.log(file, `${Math.round(statSync(at(file)).size / 1024)} KB`); };

await saved(sharp(at('ads/person.png')).webp({ quality: 84, alphaQuality: 90, effort: 6 }), 'static/photos/offer-person.webp');
await saved(sharp(at('ads/light.svg')).resize(1100).webp({ quality: 40, alphaQuality: 60, effort: 6 }), 'static/photos/offer-light.webp');
for (const [from, to] of [['en', 'offer'], ['ar', 'offerar']]) for (const [width, size] of [[640, ''], [468, '-s']]) {
  await saved(sharp(at(`ads/app-${from}.webp`)).resize(width).webp({ quality: 82, effort: 6 }), `static/app/${to}${size}.webp`);
}

const STYLE = `
*{box-sizing:border-box;margin:0}
body{width:var(--w);height:var(--h);overflow:hidden;font-family:'Gabarito','IBM Plex Sans Arabic',sans-serif;color:#fff}
.sheet{position:relative;width:var(--w);height:var(--h);overflow:hidden;background:radial-gradient(120% 70% at 50% 58%,#5bbcff 0,#2a83f7 38%,#1457d8 72%,#0b3aa6 100%)}
.sheet>*{position:absolute}
.beam{inset:-20%;background:conic-gradient(from 205deg at 50% 62%,transparent 0 6deg,rgb(255 255 255/.13) 9deg 15deg,transparent 19deg 34deg,rgb(255 255 255/.09) 38deg 48deg,transparent 52deg 74deg,rgb(255 255 255/.12) 78deg 86deg,transparent 90deg 112deg,rgb(255 255 255/.08) 116deg 128deg,transparent 133deg)}
.globe{opacity:.16;width:var(--globe);inset-inline-start:calc(var(--globe)*-.32);top:calc(var(--h)*.2)}
.tab{z-index:5;top:0;inset-inline-end:0;padding:calc(var(--logo)*.65) calc(var(--logo)*.83) calc(var(--logo)*.57) calc(var(--logo)*.96);background:#fff;border-end-start-radius:calc(var(--logo)*1.2)}
.tab img{display:block;height:var(--logo)}
.say{z-index:4;inset-inline:var(--sayx,0) var(--saye,0);top:var(--say);text-align:var(--align,center);font-weight:900;line-height:1.02;letter-spacing:-.015em}
.say p{font-size:var(--big)}
.say span{display:inline-block;margin-top:14px;padding:.13em .4em .19em;border-radius:20px;background:#fff;color:#0f4fc4;font-size:var(--mid)}
[dir=rtl] .say{letter-spacing:0;font-weight:600;line-height:1.15} [dir=rtl] .say p{font-size:calc(var(--big)*.94)} [dir=rtl] .say span{padding-block:.08em .2em;margin-top:.32em;font-size:calc(var(--mid)*.92)}
.phone{z-index:2;inset-inline-end:var(--px);top:var(--py);width:var(--pw);padding:calc(var(--pw)*.026);border-radius:calc(var(--pw)*.145);background:#0c111a;box-shadow:0 0 0 calc(var(--pw)*.013) #fff,0 0 calc(var(--pw)*.17) rgb(255 255 255/.5)}
.phone img{display:block;width:100%;border-radius:calc(var(--pw)*.12)}
.who{bottom:calc(var(--foot) - 6px);inset-inline-start:var(--wx);width:var(--ww);filter:drop-shadow(0 0 2px #fff) drop-shadow(0 14px 30px rgb(5 25 80/.38))}
[dir=rtl] .who{transform:scaleX(-1)}
.light{left:-6%;width:112%;bottom:calc(var(--foot) - var(--tdown));mix-blend-mode:screen}
.light.back{transform:scaleX(-1);opacity:.75;bottom:calc(var(--foot) + var(--tup))}
.star{z-index:3;width:var(--starw);inset-inline-start:var(--sx);top:var(--sy);transform:rotate(-8deg);filter:drop-shadow(0 10px 18px rgb(5 25 80/.35))}
.star text{font-family:'Gabarito','IBM Plex Sans Arabic';font-weight:900;text-anchor:middle;fill:#10203a}
.foot{z-index:4;inset-inline:0;bottom:0;height:var(--foot);display:flex;justify-content:space-evenly;align-items:center;gap:1%;padding:0 20px;border-radius:34px 34px 0 0;background:#fff;color:#10203a;font-weight:700;font-size:var(--small)}
.foot div{display:flex;align-items:center;gap:14px} .foot svg{width:1.45em;height:1.45em;flex:none;fill:none;stroke:#1f6bf2;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.story .foot{flex-wrap:wrap;align-content:center;gap:16px 60px;justify-content:center;padding:0 40px 56px}
.story .foot div:first-child{flex-basis:100%;justify-content:center;font-size:62px;font-weight:900}
.wide .tab{inset-inline:0 auto;border-end-start-radius:0;border-end-end-radius:calc(var(--logo)*1.2);padding-inline:56px calc(var(--logo)*.96)}
.wide .light:not(.back){opacity:.75}`;
const ICONS = ['<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5M20 14v3M14 20h3M20 20v.01"/>', '<path d="M7 3h7l4 4v14H6V4a1 1 0 0 1 1-1ZM9 14l2 2 4-4"/>'];
const STAR = 'M' + Array.from({ length: 32 }, (_, i) => { const r = i % 2 ? 104 : 118, a = (Math.PI * i) / 16; return `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`; }).join('L') + 'Z';
const LOGO = '<img src="/static/brand/telebey-logo.svg">';
const page = (c, z, name, lang) => `<!doctype html><html dir="${c.dir}" style="${Object.entries(z).map(([k, v]) => `--${k}:${typeof v === 'number' ? `${v}px` : v}`).join(';')}"><meta charset="utf-8"><link rel="stylesheet" href="/fonts.css"><style>${STYLE}</style><body class="${name}"><div class="sheet"><div class="beam"></div><img class="globe" src="/ads/globe.svg"><div class="say"><p>${c.big}</p><span>${c.label}</span></div><img class="light back" src="/ads/light.svg"><div class="phone"><img src="/ads/app-${lang}.webp"></div><img class="who" src="/ads/person.png"><svg class="star" viewBox="-124 -124 248 248"><path d="${STAR}" fill="#ffc72c" stroke="#10203a" stroke-width="7" stroke-linejoin="round"/><text y="-32" font-size="50">${PLAN.gb}</text><text y="38" font-size="78">${PLAN.price}</text><text y="70" font-size="26">${c.days}</text></svg><img class="light" src="/ads/light.svg"><div class="tab">${LOGO}</div><div class="foot">${c.facts.map((t, i) => `<div><svg viewBox="0 0 24 24">${ICONS[i]}</svg><span>${t}</span></div>`).join('')}</div></div>`;

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { console.log('Playwright isn’t installed, so the pictures for social media stay as they are.'); process.exit(0); }
const TYPES = { '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const fonts = readFileSync(at('src/app.css'), 'utf8').match(/@font-face\s*{[^}]*}/g).join('\n');
const server = createServer((q, r) => {
  const { pathname } = new URL(q.url, 'http://localhost');
  const [, size, lang] = /^\/(\w+)-(\w+)\.html$/.exec(pathname) ?? [];
  if (size) return r.writeHead(200, { 'content-type': 'text/html' }).end(page(COPY[lang], SIZES[size], size, lang));
  if (pathname === '/fonts.css') return r.writeHead(200, { 'content-type': 'text/css' }).end(fonts);
  const file = [at(`.${pathname}`), at(`static${pathname}`)].find(existsSync);
  if (!file) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
}).listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));

const browser = await chromium.launch();
for (const lang of Object.keys(COPY)) for (const [size, z] of Object.entries(SIZES)) {
  const tab = await browser.newPage({ viewport: { width: z.w, height: z.h } });
  await tab.goto(`http://127.0.0.1:${server.address().port}/${size}-${lang}.html`, { waitUntil: 'networkidle' });
  await tab.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await saved(sharp(await tab.screenshot()).jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true }), `ads/telebey-uae-${size}-${lang}.jpg`);
  await tab.close();
}
await browser.close();
server.close();
