/** `node sheets.mjs <folder>`: one sheet for each pack and one with everything. */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { designs, packs } from './designs.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '.';
const here = new URL('.', import.meta.url);
const picture = (id) => `data:image/svg+xml;base64,${readFileSync(new URL(`svg/${id}.svg`, here)).toString('base64')}`;
const face = (name, file) => `@font-face{font-family:${name};src:url(data:font/woff;base64,${readFileSync(new URL(`node_modules/@fontsource/${file}`, here)).toString('base64')})}`;
const style = `<style>${face('S', 'syne/files/syne-latin-800-normal.woff')}${face('G', 'space-grotesk/files/space-grotesk-latin-500-normal.woff')}
*{box-sizing:border-box;margin:0}body{background:#ECEBE7;color:#141414;font:500 17px/1.3 G;padding:64px;width:1600px}
header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #141414;padding-bottom:22px;margin-bottom:44px}
h1{font:800 64px/1 S;letter-spacing:-2px}.grid{display:flex;flex-wrap:wrap;justify-content:center;gap:44px 36px}figure{text-align:center;width:calc((100% - 36px * (var(--n) - 1)) / var(--n))}img{display:block;width:100%}figcaption{margin-top:8px}b{font-family:S;margin-right:8px}</style>`;
const number = (d) => String(designs.indexOf(d) + 1).padStart(2, '0');
const figure = (d) => `<figure><img src="${picture(d.id)}"><figcaption><b>${number(d)}</b>${d.label}</figcaption></figure>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
async function sheet(name, title, side, columns, list) {
  await page.setContent(`<!doctype html>${style}<header><h1>${title}</h1><p>${side}</p></header><div class="grid" style="--n:${columns}">${list.map(figure).join('')}</div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
}
for (const [i, pack] of packs.entries()) {
  const list = designs.filter((d) => d.pack === i);
  await sheet(`pack-0${i + 1}`, pack, `Made with Claude, pack 0${i + 1}`, list.length === 4 ? 2 : 3, list);
}
await sheet('collection', 'Made with Claude', `${designs.length} stickers, 6 packs`, 6, designs);
await browser.close();
