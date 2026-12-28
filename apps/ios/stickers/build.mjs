/** `npm install && npm run build`: draws the collection to svg/, to the app's pictures and to the website. */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { designs } from './designs.mjs';
import { stretched } from './kit.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = new URL('.', import.meta.url);
const pictures = new URL('../ArabicDiraco/Assets.xcassets/Stickers/', here);
const website = new URL('../../web/static/stickers/', here);
const edge = (cut, color, width) => `<g fill="${color}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round">${cut.replace(/ (fill|stroke|stroke-width)="[^"]*"/g, (all, name) => (name === 'fill' && all.includes('none') ? all : name === 'stroke-width' ? ` stroke-width="${width + parseFloat(all.split('"')[1])}"` : ''))}</g>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
mkdirSync(new URL('svg/', here), { recursive: true });
for (const { id, cut, art, defs } of designs) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><defs>${defs}</defs>${edge(cut, '#D3D5DA', 41)}${edge(cut, '#fff', 36)}${art}</svg>`;
  writeFileSync(new URL(`svg/${id}.svg`, here), svg + '\n');
  writeFileSync(new URL(`${id}.svg`, website), svg + '\n');
  await page.setContent(`<style>*{margin:0}svg{display:block;width:512px;height:512px}</style>${svg}`);
  const folder = new URL(`${id}.imageset/`, pictures);
  mkdirSync(folder, { recursive: true });
  writeFileSync(new URL(`${id}.png`, folder), await page.screenshot({ omitBackground: true }));
  writeFileSync(new URL('Contents.json', folder), JSON.stringify({ images: [{ filename: `${id}.png`, idiom: 'universal' }], info: { author: 'xcode', version: 1 } }, null, 2) + '\n');
}
await browser.close();
console.log(`${designs.length} stickers`, stretched.length ? `\nStretched lettering:\n${stretched.join('\n')}` : '');
