/**
 * Cuts the photos behind the card at the top of a page: one for wide screens, and one for phones in two sizes.
 *   pnpm -C apps/telebey photos     reads photos/*.jpg and writes static/photos/*.webp
 *
 * A new photo: put it in photos/, give it a line here and choose the parts, in dots of the photo. On a wide screen the card covers the
 * lower left (the lower right on the Arabic page), so nobody's face should be there. Is there no room for the card, then name the photo
 * at `aside` in src/lib/components/SceneHero.svelte, which moves it over. `turns` makes a second one for the Arabic page that is turned
 * around, which is only right for a photo without letters in it.
 */
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [from = resolve(root, 'photos'), to = resolve(root, 'static/photos')] = process.argv.slice(2);

const PHOTOS = {
  personal: { from: 'sofa.jpg', wide: { left: 0, top: 60, width: 1470, height: 735 }, phone: { left: 230, top: 92, width: 1010, height: 783 }, turns: true },
  // The people are on the left here, so on wide screens the card of this page is always on the right.
  business: { from: 'office.jpg', wide: { left: 0, top: 150, width: 1470, height: 735 }, phone: { left: 130, top: 178, width: 640, height: 496 } },
  // In the place of the drawing that was there before.
  homenet: { from: 'homenet.jpg', to: 'scenes', wide: { left: 0, top: 0, width: 1470, height: 827 }, phone: { left: 103, top: 0, width: 1264, height: 980 }, turns: true }
};

mkdirSync(to, { recursive: true });
for (const [name, p] of Object.entries(PHOTOS)) {
  const file = resolve(from, p.from);
  if (!existsSync(file)) { console.log(`${p.from} isn't there, so ${name} is left as it is.`); continue; }
  const wide = () => sharp(file).extract(p.wide);
  const files = {
    [`${name}-wide.webp`]: wide(),
    ...(p.turns ? { [`${name}-wide-rtl.webp`]: wide().flop() } : {}),
    [`${name}-phone.webp`]: sharp(file).extract(p.phone).resize(1104, 856, { fit: 'cover' }),
    ...(p.to ? {} : { [`${name}-phone-s.webp`]: sharp(file).extract(p.phone).resize(780, 605, { fit: 'cover' }) })
  };
  for (const [name, picture] of Object.entries(files)) {
    const out = resolve(to, p.to ? `../${p.to}` : '.', name);
    await picture.webp({ quality: 70, effort: 6, smartSubsample: true }).toFile(out);
    console.log(name, `${Math.round(statSync(out).size / 1024)} KB`);
  }
}
