/**
 * Telebey Media Lifecycle & Image Optimization Adapter
 * Inspired by droppjs/Dropp (MIT) storage adapter & lifecycle architecture.
 *
 * Responsibilities:
 * - Download permitted official product images (strict HTTP(S), MIME, & size validation)
 * - Compute SHA-256 hash for content-addressed duplicate detection
 * - Generate optimized WebP, AVIF, and 360px thumbnail derivatives via sharp (when available)
 * - Preserve source URL, license status, dimensions, and attribution metadata
 */

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export interface ProcessedMediaAsset {
  sha256: string;
  mimeType: string;
  bytes: number;
  width: number;
  height: number;
  originalPath: string;
  webpPath: string;
  avifPath: string;
  thumbPath: string;
  sourceUrl: string;
  licenseStatus: 'verified_open_icecat' | 'verified_licensed' | 'pending_review' | 'rejected';
  licenseText: string;
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

function isSafePublicUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local') || /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function loadSharp(): Promise<any | null> {
  try {
    const mod = await import('sharp');
    return mod.default ?? mod;
  } catch {
    return null;
  }
}

export function defaultCatalogMediaDir(): string {
  return resolve(process.env.CATALOG_MEDIA_DIR || join(process.cwd(), 'data', 'catalog-media'));
}

export async function downloadAndOptimizeImage(input: {
  sourceUrl: string;
  storageDir?: string;
  licenseStatus: ProcessedMediaAsset['licenseStatus'];
  licenseText: string;
}): Promise<{ ok: true; asset: ProcessedMediaAsset } | { ok: false; error: string }> {
  if (!isSafePublicUrl(input.sourceUrl)) {
    return { ok: false, error: 'Image URL rejected (must be public HTTP/HTTPS).' };
  }

  let res: Response;
  try {
    res = await fetch(input.sourceUrl, {
      headers: {
        Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8',
        'User-Agent': 'TelebeyMediaPipeline/1.0 (+https://telebey.com)'
      },
      signal: AbortSignal.timeout(20_000)
    });
  } catch (err) {
    return { ok: false, error: `Download failed: ${err instanceof Error ? err.message : String(err)}` };
  }

  if (!res.ok) return { ok: false, error: `Image server returned HTTP ${res.status}` };
  const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_MIMES.has(contentType)) {
    return { ok: false, error: `Unsupported image content-type: ${contentType || 'unknown'}` };
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
    return { ok: false, error: `Image size out of bounds (${buf.length} bytes)` };
  }

  const sha256 = createHash('sha256').update(buf).digest('hex');
  const dir = resolve(input.storageDir || defaultCatalogMediaDir());
  await mkdir(dir, { recursive: true });

  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : contentType === 'image/avif' ? 'avif' : 'jpg';
  const originalFile = `${sha256}.${ext}`;
  const originalPath = join(dir, originalFile);
  await writeFile(originalPath, buf);

  let width = 0;
  let height = 0;
  let webpPath = '';
  let avifPath = '';
  let thumbPath = '';

  const sharp = await loadSharp();
  if (sharp) {
    try {
      const meta = await sharp(buf).metadata();
      width = Number(meta.width || 0);
      height = Number(meta.height || 0);

      const webpFile = join(dir, `${sha256}.webp`);
      await sharp(buf).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toFile(webpFile);
      webpPath = webpFile;

      const avifFile = join(dir, `${sha256}.avif`);
      await sharp(buf).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).avif({ quality: 62 }).toFile(avifFile);
      avifPath = avifFile;

      const thumbFile = join(dir, `${sha256}.thumb.webp`);
      await sharp(buf).resize({ width: 360, height: 360, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(thumbFile);
      thumbPath = thumbFile;
    } catch {
      // Keep original file if derivative encoding fails on an unusual image
    }
  }

  return {
    ok: true,
    asset: {
      sha256,
      mimeType: contentType,
      bytes: buf.length,
      width,
      height,
      originalPath,
      webpPath,
      avifPath,
      thumbPath,
      sourceUrl: input.sourceUrl,
      licenseStatus: input.licenseStatus,
      licenseText: input.licenseText
    }
  };
}
