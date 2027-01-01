import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { onlyThePicture } from './photoData';

/** Member photos, kept next to the local database. Set HOMENET_UPLOAD_DIR to keep them elsewhere. */
const UPLOAD_DIR = resolve(process.env.HOMENET_UPLOAD_DIR || '.data/uploads');
export const MAX_PHOTOS = 8;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
type Extension = keyof typeof TYPES;

/** The type comes from the file's own first bytes, not from its name. */
function detect(bytes: Buffer): Extension | null {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

/** Saves the photos of a form field and returns their addresses, or null when one of them is not acceptable. */
export async function savePhotos(files: FormDataEntryValue[], max = MAX_PHOTOS): Promise<string[] | null> {
  const photos = files.filter((f): f is File => typeof f !== 'string' && f.size > 0);
  if (photos.length > max || photos.some((f) => f.size > MAX_PHOTO_BYTES)) return null;
  const checked: { name: string; bytes: Buffer }[] = [];
  for (const photo of photos) {
    const bytes = Buffer.from(await photo.arrayBuffer());
    const extension = detect(bytes);
    const clean = extension && onlyThePicture(bytes, extension);
    if (!clean) return null;
    checked.push({ name: `${randomBytes(16).toString('hex')}.${extension}`, bytes: clean });
  }
  await mkdir(UPLOAD_DIR, { recursive: true });
  await Promise.all(checked.map(({ name, bytes }) => writeFile(resolve(UPLOAD_DIR, name), bytes)));
  return checked.map(({ name }) => `/uploads/${name}`);
}

const NAME = /^[0-9a-f]{32}\.(jpg|png|webp)$/;

export async function readPhoto(name: string): Promise<{ bytes: Buffer; type: string } | null> {
  const match = NAME.exec(name);
  if (!match) return null;
  const bytes = await readFile(resolve(UPLOAD_DIR, name)).catch(() => null);
  return bytes && { bytes, type: TYPES[match[1] as Extension] };
}

/** Removes photos that are no longer used; the site's own pictures are left alone. */
export async function deletePhotos(urls: string[]): Promise<void> {
  const names = urls.filter((url) => url.startsWith('/uploads/')).map((url) => url.slice('/uploads/'.length));
  await Promise.all(names.filter((name) => NAME.test(name)).map((name) => rm(resolve(UPLOAD_DIR, name), { force: true })));
}
