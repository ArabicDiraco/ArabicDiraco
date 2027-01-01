import { randomBytes } from 'node:crypto';
import { createReadStream, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import catalog from '$lib/i18n/catalog.json';
import ar from '$lib/i18n/ar.json';
import type { Lang } from '$lib/i18n/paths';
import { MEDIA_SLOTS, SECTIONS } from '$lib/i18n/slots';
import { uploadsDir } from './places';
import { getDb, listPlans, logAudit } from './telebeyStore';
import { listCountries, listProducts, listStores } from './telebeySiteStore';

/**
 * What Admin has changed on the website: text per language, pictures, and hidden sections.
 * Everything else comes from the code, so an untouched site needs no rows here.
 */
type Kind = Lang | 'media' | 'hidden';
const AR = ar as Record<string, string>;

let table: Promise<unknown> | null = null;
let cache: Record<Kind, Record<string, string>> | null = null;

async function db() {
  const client = await getDb();
  table ??= client
    .execute('CREATE TABLE IF NOT EXISTS telebey_content (kind TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (kind, key))')
    .catch((err) => { table = null; throw err; });
  await table;
  return client;
}

async function edits(): Promise<Record<Kind, Record<string, string>>> {
  if (cache) return cache;
  const out: Record<Kind, Record<string, string>> = { en: {}, ar: {}, media: {}, hidden: {} };
  for (const r of (await (await db()).execute('SELECT kind, key, value FROM telebey_content')).rows) {
    const kind = String(r.kind) as Kind;
    if (out[kind]) out[kind][String(r.key)] = String(r.value);
  }
  return (cache = out);
}

/** For the page layout. */
export async function contentFor(lang: Lang) {
  const all = await edits();
  return { edits: all[lang], media: all.media, hidden: Object.keys(all.hidden) };
}

/** Everything that can be edited, for Admin. */
export async function editorView() {
  const [all, plans, products, countries, stores] = await Promise.all([
    edits(), listPlans(true), listProducts(true), listCountries(true), listStores(true)
  ]);
  const seen = new Set<string>();
  const item = (key: string) => ({ key, en: all.en[key] ?? key, ar: all.ar[key] ?? AR[key] ?? '', edited: key in all.en || key in all.ar });
  const group = (page: string, keys: string[]) => ({
    page,
    items: keys.filter((k) => k && !seen.has(k) && seen.add(k)).map(item)
  });
  return {
    groups: [
      ...(catalog as { page: string; texts: string[] }[]).map((g) => group(g.page, g.texts)),
      group('Plans you sell', plans.flatMap((p) => [p.name, p.dataLabel, p.description, ...p.features])),
      group('Products you sell', products.flatMap((p) => [p.name, p.description, p.category])),
      group('Stores', stores.flatMap((s) => [s.name, s.address, s.hours])),
      group('Countries', countries.map((c) => c.name))
    ].filter((g) => g.items.length > 0),
    media: MEDIA_SLOTS.map((m) => ({ ...m, current: all.media[m.key] || m.original, edited: m.key in all.media })),
    sections: SECTIONS.map((s) => ({ ...s, shown: !(s.key in all.hidden) }))
  };
}

const placeholders = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join(' ');

/** Saves one change. An empty value goes back to the original. */
export async function saveContent(kind: string, key: string, value: string, actor: string): Promise<void> {
  if (!['en', 'ar', 'media', 'hidden'].includes(kind)) throw new Error('Unknown kind of content.');
  if (!key || key.length > 3000) throw new Error('Unknown text.');
  const clean = value.trim();
  if (clean.length > 5000) throw new Error('That text is too long.');
  if ((kind === 'en' || kind === 'ar') && clean && placeholders(clean) !== placeholders(key)) {
    throw new Error(`Keep ${placeholders(key) || 'the text without {…}'} in the text. The site fills it in.`);
  }
  if (kind === 'media') {
    if (!MEDIA_SLOTS.some((m) => m.key === key)) throw new Error('Unknown picture.');
    if (clean && !/^\/[\w./ -]+$/.test(clean) && !/^https:\/\/[^\s"'<>]+$/.test(clean)) throw new Error('Use an uploaded file or an https:// address.');
  }
  if (kind === 'hidden' && !SECTIONS.some((s) => s.key === key)) throw new Error('Unknown section.');

  const client = await db();
  const original = kind === 'en' ? key : kind === 'ar' ? (AR[key] ?? '') : '';
  if (!clean || clean === original) {
    await client.execute({ sql: 'DELETE FROM telebey_content WHERE kind = ? AND key = ?', args: [kind, key] });
  } else {
    await client.execute({
      sql: `INSERT INTO telebey_content (kind, key, value, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (kind, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      args: [kind, key, clean, new Date().toISOString()]
    });
  }
  cache = null;
  await logAudit(actor, 'EDIT_SITE', kind, key.slice(0, 120));
}

// ─── Uploads ────────────────────────────────────────────────────────────────

// No SVG: it can carry scripts.
const TYPES: Record<string, { type: string; magic: (b: Buffer) => boolean }> = {
  png: { type: 'image/png', magic: (b) => b.subarray(0, 4).toString('latin1') === '\x89PNG' },
  jpg: { type: 'image/jpeg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 },
  webp: { type: 'image/webp', magic: (b) => b.subarray(8, 12).toString('latin1') === 'WEBP' },
  gif: { type: 'image/gif', magic: (b) => b.subarray(0, 4).toString('latin1') === 'GIF8' },
  mp4: { type: 'video/mp4', magic: (b) => b.subarray(4, 8).toString('latin1') === 'ftyp' },
  webm: { type: 'video/webm', magic: (b) => b.readUInt32BE(0) === 0x1a45dfa3 }
};

export function saveUpload(bytes: Buffer): string {
  if (bytes.length < 16) throw new Error('The file is empty.');
  const ext = Object.keys(TYPES).find((e) => TYPES[e].magic(bytes));
  if (!ext) throw new Error('Use a PNG, JPG, WebP, GIF, MP4 or WebM file.');
  mkdirSync(uploadsDir(), { recursive: true });
  const name = `${randomBytes(12).toString('hex')}.${ext}`;
  writeFileSync(resolve(uploadsDir(), name), bytes);
  return `/media/${name}`;
}

/** Serves an upload. Safari only plays video when byte ranges work. */
export function readUpload(name: string, range: string | null): Response | null {
  const m = /^[0-9a-f]{24}\.(\w+)$/.exec(name);
  if (!m || !TYPES[m[1]]) return null;
  const file = resolve(uploadsDir(), name);
  let size: number;
  try { size = statSync(file).size; } catch { return null; }
  const headers: Record<string, string> = {
    'content-type': TYPES[m[1]].type,
    'x-content-type-options': 'nosniff',
    'cache-control': 'public, max-age=31536000, immutable',
    'accept-ranges': 'bytes'
  };
  const r = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
  let start = 0;
  let end = size - 1;
  if (r && (r[1] || r[2])) {
    if (r[1]) { start = Number(r[1]); if (r[2]) end = Math.min(end, Number(r[2])); }
    else start = Math.max(0, size - Number(r[2]));
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['content-length'] = String(end - start + 1);
  const body = Readable.toWeb(createReadStream(file, { start, end })) as unknown as ReadableStream;
  return new Response(body, { status: headers['content-range'] ? 206 : 200, headers });
}
