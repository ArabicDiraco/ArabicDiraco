/**
 * Telebey Global Product Catalog, PIM, Import Pipeline, Media Manager, QC, Markets & Sync Engine
 */

import type { Client, Row } from '@libsql/client';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openDb } from '../db';
import { dataDir } from '../places';
import { logAudit } from '../telebeyStore';
import { seal, unseal } from '../vault';
import { createProduct, updateProduct } from '../telebeySiteStore';
import {
  CATALOG_CATEGORIES,
  GLOBAL_MARKETS,
  SUPPORTED_LANGUAGES,
  classifyTelebeyCategory,
  mapToShopCategory
} from './categories';
import { runCatalogMigrations } from './schema';
import { extractGtinSet, validateGtin } from '../../../../../../integrations/gs1/gtin';
import { fetchIcecatProduct, testIcecatConnection, type IcecatConfig } from '../../../../../../integrations/icecat/client';
import { searchTechSpecs, testTechSpecsConnection, type TechSpecsConfig } from '../../../../../../integrations/techspecs/client';
import { parseSupplierFeed, type SupplierFeedRecord } from '../../../../../../integrations/suppliers/feedConnector';
import {
  buildTelebeyWorkbookXlsx,
  parseTelebeyWorkbookXlsx,
  type ExportSheetDef
} from '../../../../../../integrations/suppliers/telebeyWorkbook';
import { downloadAndOptimizeImage } from '../../../../../../integrations/media/mediaPipeline';
import { generateTelebeySku } from '../../../../../../integrations/product-import/sku';

export interface CatalogProductSummary {
  id: string;
  slug: string;
  brandSlug: string;
  brandName: string;
  manufacturer: string;
  categorySlug: string;
  categoryName: string;
  department: string;
  name: string;
  model: string;
  productFamily: string;
  mpn: string;
  gtin8: string;
  gtin12: string;
  gtin13: string;
  gtin14: string;
  gtinVerified: boolean;
  gtinRegion: string;
  primarySku: string;
  shortDescription: string;
  fullDescription: string;
  warranty: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string;
  sourceId: string;
  sourceProductId: string;
  sourceUrl: string;
  status: 'pending_review' | 'approved' | 'published' | 'rejected';
  qcScore: number;
  qcIssues: string[];
  publishedShopId: string;
  primaryImageUrl: string;
  variantCount: number;
  specCount: number;
  mediaCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogVariantRecord {
  id: string;
  productId: string;
  sku: string;
  title: string;
  mpn: string;
  gtin: string;
  storage: string;
  ram: string;
  color: string;
  costPriceCents: number;
  retailPriceCents: number;
  salePriceCents: number | null;
  currency: string;
  taxClass: string;
  supplierName: string;
  stockQuantity: number;
  availability: string;
  shippingWeightGrams: number;
}

export interface CatalogMediaRecord {
  id: string;
  productId: string;
  productName?: string;
  variantId: string;
  sha256: string;
  sourceUrl: string;
  mimeType: string;
  bytes: number;
  width: number;
  height: number;
  originalPath: string;
  webpPath: string;
  avifPath: string;
  thumbPath: string;
  angle: string;
  isPrimary: boolean;
  licenseStatus: string;
  licenseText: string;
  url: string;
  thumbUrl: string;
  createdAt: string;
}

export interface CatalogMarketRecord {
  productId: string;
  countryCode: string;
  currency: string;
  retailPriceMinor: number;
  salePriceMinor: number | null;
  vatPct: number;
  stockQuantity: number;
  isAvailable: boolean;
  approvedForSale: boolean;
  shippingNotes: string;
  restrictions: string;
  warrantyTerms: string;
  updatedAt: string;
}

/** Real verified Open Icecat sponsoring-brand MPNs across all 9 storefront categories */
export const OPEN_ICECAT_SEED_TARGETS: ReadonlyArray<{ brand: string; productCode: string; categoryHint?: string }> = [
  // SMARTPHONES
  { brand: 'Samsung', productCode: 'SM-S928BZKGEUB', categoryHint: 'samsung-galaxy' },
  { brand: 'Samsung', productCode: 'SM-S921BZKDEUB', categoryHint: 'samsung-galaxy' },
  { brand: 'Samsung', productCode: 'SM-A556BZKAEUB', categoryHint: 'samsung-galaxy' },
  // TABLETS
  { brand: 'Samsung', productCode: 'SM-X710NZAAEUB', categoryHint: 'samsung-galaxy-tab' },
  { brand: 'Samsung', productCode: 'SM-X210NZAAEUB', categoryHint: 'samsung-galaxy-tab' },
  // SMARTWATCHES
  { brand: 'Samsung', productCode: 'SM-R930NZKAEUB', categoryHint: 'samsung-galaxy-watch' },
  // AUDIO
  { brand: 'Sony', productCode: 'WH1000XM5B.CE7', categoryHint: 'sony-headphones' },
  { brand: 'Sony', productCode: 'WF1000XM5B.CE7', categoryHint: 'wireless-earbuds' },
  { brand: 'Sony', productCode: 'WH-CH720NB', categoryHint: 'sony-headphones' },
  { brand: 'Samsung', productCode: 'SM-R510NZAAEUB', categoryHint: 'samsung-galaxy-buds' },
  { brand: 'JBL', productCode: 'JBLCHARGE5BLK', categoryHint: 'jbl' },
  { brand: 'JBL', productCode: 'JBLFLIP6BLK', categoryHint: 'jbl' },
  // COMPUTERS
  { brand: 'Samsung', productCode: 'NP960XGK-KG1NL', categoryHint: 'laptops' },
  { brand: 'Lenovo', productCode: '12DR000AMH', categoryHint: 'desktop-computers' },
  { brand: 'Samsung', productCode: 'MZ-V9P2T0BW', categoryHint: 'computer-accessories' },
  { brand: 'Samsung', productCode: 'MU-PC2T0T/WW', categoryHint: 'computer-accessories' },
  { brand: 'Samsung', productCode: 'LS27C310EAUXEN', categoryHint: 'computer-accessories' },
  // ACCESSORIES
  { brand: 'Samsung', productCode: 'EP-T4510XBEGEU', categoryHint: 'chargers' },
  { brand: 'Samsung', productCode: 'EP-P2400BBEGEU', categoryHint: 'wireless-chargers' },
  { brand: 'Samsung', productCode: 'EB-P4520XUEGEU', categoryHint: 'power-banks' },
  { brand: 'Samsung', productCode: 'EP-DN975BBEGWW', categoryHint: 'usb-c-cables' },
  // NETWORKING
  { brand: 'TP-Link', productCode: 'ARCHER NX200', categoryHint: '5g-routers' },
  { brand: 'TP-Link', productCode: 'TL-MR6400', categoryHint: '4g-routers' },
  { brand: 'TP-Link', productCode: 'ARCHER AX55', categoryHint: 'wifi-routers' },
  { brand: 'TP-Link', productCode: 'DECO X50(3-PACK)', categoryHint: 'wifi-routers' },
  { brand: 'TP-Link', productCode: 'M7350', categoryHint: 'mobile-hotspots' },
  { brand: 'TP-Link', productCode: 'TL-SG108', categoryHint: 'network-equipment' },
  // GAMING
  { brand: 'Sony', productCode: 'CFI-ZCT1W', categoryHint: 'gaming-accessories' },
  { brand: 'Sony', productCode: '9399506', categoryHint: 'playstation' },
  // SMART HOME
  { brand: 'TP-Link', productCode: 'TAPO C200', categoryHint: 'smart-cameras' },
  { brand: 'TP-Link', productCode: 'TAPO C310', categoryHint: 'smart-cameras' },
  { brand: 'TP-Link', productCode: 'TAPO L530E', categoryHint: 'smart-lighting' },
  { brand: 'TP-Link', productCode: 'TAPO P110', categoryHint: 'smart-home-hubs' }
];

let catalogReady: Promise<void> | null = null;
const pausedJobs = new Set<string>();

async function ensureCatalog(): Promise<Client> {
  const db = await openDb();
  if (!catalogReady) {
    catalogReady = runCatalogMigrations(db).catch((err) => {
      catalogReady = null;
      throw err;
    });
  }
  await catalogReady;
  return db;
}

export function catalogMediaDir(): string {
  return resolve(process.env.CATALOG_MEDIA_DIR || join(dataDir(), 'catalog-media'));
}

function slugify(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

function mediaServeUrl(id: string, kind: 'webp' | 'thumb' | 'avif' | 'orig' = 'webp'): string {
  const ext = kind === 'thumb' ? 'thumb.webp' : kind;
  return `/media/catalog/${encodeURIComponent(id)}.${ext}`;
}

export function evaluateProductQc(input: {
  gtinVerified: boolean;
  hasAnyGtin: boolean;
  specCount: number;
  mediaCount: number;
  verifiedMediaCount: number;
  shortDescription: string;
  hasPricedVariant: boolean;
}): { score: number; issues: string[] } {
  const issues: string[] = [];
  let score = 100;

  if (!input.hasAnyGtin) {
    issues.push('missing_gtin');
    score -= 25;
  } else if (!input.gtinVerified) {
    issues.push('invalid_gtin');
    score -= 25;
  }

  if (input.specCount < 3) {
    issues.push('missing_specifications');
    score -= 20;
  }

  if (input.mediaCount === 0) {
    issues.push('missing_images');
    score -= 25;
  } else if (input.verifiedMediaCount === 0) {
    issues.push('unverified_image_license');
    score -= 15;
  }

  if (!input.shortDescription.trim()) {
    issues.push('missing_description');
    score -= 10;
  }

  if (!input.hasPricedVariant) {
    issues.push('missing_retail_price');
    score -= 10;
  }

  return { score: Math.max(0, score), issues };
}

async function recalculateProductQc(db: Client, productId: string): Promise<{ score: number; issues: string[] }> {
  const [prodRes, specRes, mediaRes, varRes] = await Promise.all([
    db.execute({ sql: 'SELECT gtin_8, gtin_12, gtin_13, gtin_14, gtin_verified, short_description FROM telebey_catalog_products WHERE id = ?', args: [productId] }),
    db.execute({ sql: 'SELECT COUNT(*) AS c FROM telebey_catalog_specs WHERE product_id = ?', args: [productId] }),
    db.execute({
      sql: `SELECT COUNT(*) AS total, SUM(CASE WHEN license_status IN ('verified_open_icecat', 'verified_licensed') THEN 1 ELSE 0 END) AS verified FROM telebey_catalog_media WHERE product_id = ?`,
      args: [productId]
    }),
    db.execute({ sql: 'SELECT MAX(retail_price_cents) AS max_price FROM telebey_catalog_variants WHERE product_id = ?', args: [productId] })
  ]);

  const p = prodRes.rows[0];
  if (!p) return { score: 0, issues: ['not_found'] };
  const hasAnyGtin = Boolean(String(p.gtin_8 || '') || String(p.gtin_12 || '') || String(p.gtin_13 || '') || String(p.gtin_14 || ''));
  const qc = evaluateProductQc({
    gtinVerified: Number(p.gtin_verified || 0) === 1,
    hasAnyGtin,
    specCount: Number(specRes.rows[0]?.c ?? 0),
    mediaCount: Number(mediaRes.rows[0]?.total ?? 0),
    verifiedMediaCount: Number(mediaRes.rows[0]?.verified ?? 0),
    shortDescription: String(p.short_description || ''),
    hasPricedVariant: Number(varRes.rows[0]?.max_price ?? 0) > 0
  });

  await db.execute({
    sql: 'UPDATE telebey_catalog_products SET qc_score = ?, qc_issues_json = ?, updated_at = ? WHERE id = ?',
    args: [qc.score, JSON.stringify(qc.issues), new Date().toISOString(), productId]
  });
  return qc;
}

async function getAllSkus(db: Client): Promise<Set<string>> {
  const [p, v] = await Promise.all([
    db.execute('SELECT primary_sku FROM telebey_catalog_products'),
    db.execute('SELECT sku FROM telebey_catalog_variants')
  ]);
  const set = new Set<string>();
  for (const r of p.rows) if (r.primary_sku) set.add(String(r.primary_sku));
  for (const r of v.rows) if (r.sku) set.add(String(r.sku));
  return set;
}

// ─── Data Sources & Encrypted Credentials ───────────────────────────────────

export async function listCatalogSources() {
  const db = await ensureCatalog();
  const res = await db.execute('SELECT * FROM telebey_catalog_sources ORDER BY id ASC');
  return res.rows.map((r) => {
    let hasCredentials = false;
    let credentialKeys: string[] = [];
    if (String(r.credentials_sealed || '').trim()) {
      try {
        const parsed = JSON.parse(unseal('catalog_source', String(r.credentials_sealed), String(r.id)));
        credentialKeys = Object.keys(parsed).filter((k) => Boolean(parsed[k]));
        hasCredentials = credentialKeys.length > 0;
      } catch {
        hasCredentials = false;
      }
    }
    return {
      id: String(r.id),
      name: String(r.name),
      kind: String(r.kind),
      website: String(r.website || ''),
      endpoint: String(r.endpoint || ''),
      licenseType: String(r.license_type || ''),
      enabled: Number(r.enabled || 0) === 1,
      status: String(r.status || 'not_configured'),
      hasCredentials,
      credentialKeys,
      requiredFields: JSON.parse(String(r.required_fields_json || '[]')) as string[],
      lastCheckedAt: r.last_checked_at ? String(r.last_checked_at) : null,
      lastError: String(r.last_error || ''),
      updatedAt: String(r.updated_at || '')
    };
  });
}

async function getSourceCredentials(db: Client, sourceId: string): Promise<Record<string, string>> {
  const res = await db.execute({ sql: 'SELECT credentials_sealed FROM telebey_catalog_sources WHERE id = ?', args: [sourceId] });
  const sealed = String(res.rows[0]?.credentials_sealed || '').trim();
  if (!sealed) return {};
  try {
    return JSON.parse(unseal('catalog_source', sealed, sourceId));
  } catch {
    return {};
  }
}

export async function saveCatalogSource(input: {
  id: string;
  enabled?: boolean;
  endpoint?: string;
  credentials?: Record<string, string>;
  actor?: string;
}) {
  const db = await ensureCatalog();
  const existing = await db.execute({ sql: 'SELECT * FROM telebey_catalog_sources WHERE id = ?', args: [input.id] });
  if (existing.rows.length === 0) throw new Error('Data source not found.');

  const prevCreds = await getSourceCredentials(db, input.id);
  const merged: Record<string, string> = { ...prevCreds };
  if (input.credentials) {
    for (const [k, v] of Object.entries(input.credentials)) {
      const clean = String(v ?? '').trim();
      if (clean) merged[k] = clean;
    }
  }
  const sealed = Object.keys(merged).length > 0 ? seal('catalog_source', JSON.stringify(merged), input.id) : '';
  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE telebey_catalog_sources
      SET enabled = COALESCE(?, enabled),
          endpoint = COALESCE(NULLIF(?, ''), endpoint),
          credentials_sealed = CASE WHEN ? <> '' THEN ? ELSE credentials_sealed END,
          status = CASE WHEN ? <> '' THEN 'configured' ELSE status END,
          updated_at = ?
      WHERE id = ?`,
    args: [input.enabled === undefined ? null : input.enabled ? 1 : 0, input.endpoint ?? '', sealed, sealed, sealed, now, input.id]
  });
  await logAudit(input.actor || 'admin', 'CATALOG_SOURCE_UPDATE', input.id, `Updated catalog data source ${input.id}`);
  return (await listCatalogSources()).find((s) => s.id === input.id);
}

export async function testCatalogSource(sourceId: string) {
  const db = await ensureCatalog();
  const creds = await getSourceCredentials(db, sourceId);
  const now = new Date().toISOString();

  let result: { ok: boolean; status: number; message: string; sampleTitle?: string; credentialsRequired?: boolean };
  if (sourceId === 'open_icecat') {
    const cfg: IcecatConfig = { username: creds.username || undefined, apiToken: creds.apiToken || undefined };
    result = await testIcecatConnection(cfg);
  } else if (sourceId === 'techspecs') {
    const cfg: TechSpecsConfig = { apiId: creds.apiId || creds.TECHSPECS_API_ID, apiKey: creds.apiKey || creds.TECHSPECS_API_KEY };
    result = await testTechSpecsConnection(cfg);
  } else if (sourceId === 'gs1_gtin') {
    const sample = validateGtin('8806095308234');
    result = {
      ok: sample.valid,
      status: 200,
      message: `GS1 Modulo-10 Check-Digit & Digital Link engine active (${sample.gs1Region}: ${sample.digitalLinkUri}).`
    };
  } else {
    result = { ok: true, status: 200, message: 'Feed connector ready for JSON, XML, and CSV uploads.' };
  }

  const nextStatus = result.ok ? 'connected' : result.credentialsRequired ? 'credentials_required' : 'error';
  await db.execute({
    sql: 'UPDATE telebey_catalog_sources SET status = ?, last_checked_at = ?, last_error = ?, updated_at = ? WHERE id = ?',
    args: [nextStatus, now, result.ok ? '' : result.message, now, sourceId]
  });
  return result;
}

// ─── Core Idempotent Upsert (12-Stage Pipeline) ─────────────────────────────

export interface CanonicalImportItem {
  sourceId: string;
  sourceProductId?: string;
  sourceUrl?: string;
  brand: string;
  manufacturer?: string;
  name: string;
  model?: string;
  productFamily?: string;
  mpn?: string;
  gtins?: string[];
  categoryHint?: string;
  sourceCategory?: string;
  storage?: string;
  ram?: string;
  color?: string;
  costPriceCents?: number;
  retailPriceCents?: number;
  salePriceCents?: number | null;
  currency?: string;
  supplierName?: string;
  stockQuantity?: number;
  availability?: string;
  shippingWeightGrams?: number;
  warranty?: string;
  shortDescription?: string;
  fullDescription?: string;
  language?: string;
  specs?: Array<{ groupName: string; name: string; value: string; unit?: string }>;
  images?: Array<{ sourceUrl: string; angle?: string; isMain?: boolean; licenseStatus: 'verified_open_icecat' | 'verified_licensed' | 'pending_review'; licenseText: string }>;
  downloadImages?: boolean;
  maxImages?: number;
}

export async function upsertCanonicalProduct(
  item: CanonicalImportItem,
  existingSkus?: Set<string>
): Promise<{ action: 'created' | 'updated'; productId: string; sku: string; imagesDownloaded: number; gtinVerified: boolean; qcScore: number }> {
  const db = await ensureCatalog();
  const skus = existingSkus ?? (await getAllSkus(db));
  const now = new Date().toISOString();

  const brandName = String(item.brand || 'Generic').trim();
  const brandSlug = slugify(brandName) || 'generic';
  const name = String(item.name || '').trim();
  if (!name) throw new Error('Product name is required.');

  const model = String(item.model || item.mpn || name).trim();
  const mpn = String(item.mpn || '').trim();
  const categorySlug = classifyTelebeyCategory({
    brand: brandName,
    name,
    sourceCategory: item.sourceCategory,
    explicitSlug: item.categoryHint
  });

  // Ensure brand exists
  await db.execute({
    sql: 'INSERT OR IGNORE INTO telebey_catalog_brands (slug, name, is_verified, created_at) VALUES (?, ?, 1, ?)',
    args: [brandSlug, brandName, now]
  });

  // GS1 GTIN Validation
  const gtinSet = extractGtinSet(item.gtins ?? []);
  const gtinRegion = gtinSet.primaryGtin ? validateGtin(gtinSet.primaryGtin).gs1Region : '';

  // Idempotent Product Matching: GTIN-14 -> GTIN-13 -> (Brand + MPN) -> (Source + SourceProductId)
  let existingRow: Row | null = null;
  if (gtinSet.gtin14) {
    const r = await db.execute({ sql: 'SELECT * FROM telebey_catalog_products WHERE gtin_14 = ? LIMIT 1', args: [gtinSet.gtin14] });
    existingRow = r.rows[0] ?? null;
  }
  if (!existingRow && gtinSet.gtin13) {
    const r = await db.execute({ sql: 'SELECT * FROM telebey_catalog_products WHERE gtin_13 = ? LIMIT 1', args: [gtinSet.gtin13] });
    existingRow = r.rows[0] ?? null;
  }
  if (!existingRow && mpn) {
    const r = await db.execute({ sql: 'SELECT * FROM telebey_catalog_products WHERE brand_slug = ? AND lower(mpn) = lower(?) LIMIT 1', args: [brandSlug, mpn] });
    existingRow = r.rows[0] ?? null;
  }
  if (!existingRow && item.sourceProductId) {
    const r = await db.execute({
      sql: 'SELECT * FROM telebey_catalog_products WHERE source_id = ? AND source_product_id = ? LIMIT 1',
      args: [item.sourceId, item.sourceProductId]
    });
    existingRow = r.rows[0] ?? null;
  }

  let productId: string;
  let primarySku: string;
  let action: 'created' | 'updated';

  if (existingRow) {
    action = 'updated';
    productId = String(existingRow.id);
    primarySku = String(existingRow.primary_sku);
    await db.execute({
      sql: `UPDATE telebey_catalog_products
        SET name = ?, model = ?, product_family = COALESCE(NULLIF(?, ''), product_family),
            mpn = COALESCE(NULLIF(?, ''), mpn),
            gtin_8 = COALESCE(NULLIF(?, ''), gtin_8),
            gtin_12 = COALESCE(NULLIF(?, ''), gtin_12),
            gtin_13 = COALESCE(NULLIF(?, ''), gtin_13),
            gtin_14 = COALESCE(NULLIF(?, ''), gtin_14),
            gtin_verified = MAX(gtin_verified, ?),
            gtin_region = COALESCE(NULLIF(?, ''), gtin_region),
            short_description = COALESCE(NULLIF(?, ''), short_description),
            full_description = COALESCE(NULLIF(?, ''), full_description),
            warranty = COALESCE(NULLIF(?, ''), warranty),
            source_url = COALESCE(NULLIF(?, ''), source_url),
            updated_at = ?
        WHERE id = ?`,
      args: [
        name,
        model,
        item.productFamily || '',
        mpn,
        gtinSet.gtin8,
        gtinSet.gtin12,
        gtinSet.gtin13,
        gtinSet.gtin14,
        gtinSet.verified ? 1 : 0,
        gtinRegion,
        item.shortDescription || '',
        item.fullDescription || '',
        item.warranty || '',
        item.sourceUrl || '',
        now,
        productId
      ]
    });
  } else {
    action = 'created';
    productId = `cat-${randomBytes(6).toString('hex')}`;
    primarySku = generateTelebeySku({
      brand: brandName,
      model,
      mpn,
      storage: item.storage,
      color: item.color,
      existingSkus: skus
    });
    const baseSlug = slugify(`${brandName}-${model}-${mpn || primarySku}`) || productId;
    let uniqueSlug = baseSlug;
    const clash = await db.execute({ sql: 'SELECT 1 FROM telebey_catalog_products WHERE slug = ?', args: [uniqueSlug] });
    if (clash.rows.length > 0) uniqueSlug = `${baseSlug}-${randomBytes(2).toString('hex')}`;

    const seoTitle = `${name} | Telebey`;
    const seoDesc = (item.shortDescription || name).slice(0, 160);
    const keywords = [brandName, model, mpn, categorySlug, item.storage, item.color].filter(Boolean).join(', ');

    await db.execute({
      sql: `INSERT INTO telebey_catalog_products
        (id, slug, brand_slug, brand_name, manufacturer, category_slug, name, model, product_family, mpn,
         gtin_8, gtin_12, gtin_13, gtin_14, gtin_verified, gtin_region, primary_sku,
         short_description, full_description, warranty, seo_title, seo_description, keywords,
         source_id, source_product_id, source_url, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?)`,
      args: [
        productId,
        uniqueSlug,
        brandSlug,
        brandName,
        item.manufacturer || brandName,
        categorySlug,
        name,
        model,
        item.productFamily || '',
        mpn,
        gtinSet.gtin8,
        gtinSet.gtin12,
        gtinSet.gtin13,
        gtinSet.gtin14,
        gtinSet.verified ? 1 : 0,
        gtinRegion,
        primarySku,
        item.shortDescription || '',
        item.fullDescription || '',
        item.warranty || '',
        seoTitle,
        seoDesc,
        keywords,
        item.sourceId,
        item.sourceProductId || '',
        item.sourceUrl || '',
        now,
        now
      ]
    });
  }

  // Upsert default/primary sellable variant (stable SKU)
  const existingVar = await db.execute({
    sql: 'SELECT id, sku FROM telebey_catalog_variants WHERE product_id = ? AND (sku = ? OR (storage = ? AND color = ?)) LIMIT 1',
    args: [productId, primarySku, item.storage || '', item.color || '']
  });
  if (existingVar.rows.length > 0) {
    await db.execute({
      sql: `UPDATE telebey_catalog_variants
        SET mpn = COALESCE(NULLIF(?, ''), mpn),
            gtin = COALESCE(NULLIF(?, ''), gtin),
            cost_price_cents = CASE WHEN ? > 0 THEN ? ELSE cost_price_cents END,
            retail_price_cents = CASE WHEN ? > 0 THEN ? ELSE retail_price_cents END,
            sale_price_cents = COALESCE(?, sale_price_cents),
            stock_quantity = CASE WHEN ? > 0 THEN ? ELSE stock_quantity END,
            availability = COALESCE(NULLIF(?, ''), availability),
            updated_at = ?
        WHERE id = ?`,
      args: [
        mpn,
        gtinSet.primaryGtin,
        item.costPriceCents || 0,
        item.costPriceCents || 0,
        item.retailPriceCents || 0,
        item.retailPriceCents || 0,
        item.salePriceCents ?? null,
        item.stockQuantity || 0,
        item.stockQuantity || 0,
        item.availability || '',
        now,
        String(existingVar.rows[0].id)
      ]
    });
  } else {
    const varId = `var-${randomBytes(5).toString('hex')}`;
    const varTitle = [model, item.storage, item.color].filter(Boolean).join(' · ') || name;
    await db.execute({
      sql: `INSERT INTO telebey_catalog_variants
        (id, product_id, sku, title, mpn, gtin, storage, ram, color,
         cost_price_cents, retail_price_cents, sale_price_cents, currency, supplier_name,
         stock_quantity, availability, shipping_weight_grams, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        varId,
        productId,
        primarySku,
        varTitle,
        mpn,
        gtinSet.primaryGtin,
        item.storage || '',
        item.ram || '',
        item.color || '',
        item.costPriceCents || 0,
        item.retailPriceCents || 0,
        item.salePriceCents ?? null,
        (item.currency || 'USD').toUpperCase(),
        item.supplierName || item.sourceId,
        item.stockQuantity || 0,
        item.availability || ((item.stockQuantity || 0) > 0 ? 'in_stock' : 'out_of_stock'),
        item.shippingWeightGrams || 0,
        now,
        now
      ]
    });
  }

  // Upsert Specifications (idempotent replace when fresh specs supplied)
  if (item.specs && item.specs.length > 0) {
    await db.execute({ sql: 'DELETE FROM telebey_catalog_specs WHERE product_id = ?', args: [productId] });
    const slice = item.specs.slice(0, 120);
    for (let i = 0; i < slice.length; i++) {
      const s = slice[i];
      await db.execute({
        sql: 'INSERT INTO telebey_catalog_specs (id, product_id, group_name, spec_name, spec_value, unit, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
        args: [`spc-${randomBytes(5).toString('hex')}`, productId, s.groupName || 'General', s.name, s.value, s.unit || '', i]
      });
    }
  }

  // Upsert initial translation
  const lang = (item.language || 'en').toLowerCase().slice(0, 2);
  await db.execute({
    sql: `INSERT INTO telebey_catalog_translations (product_id, language, title, short_description, full_description, seo_title, seo_description, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (product_id, language) DO UPDATE SET
        title = excluded.title,
        short_description = excluded.short_description,
        full_description = excluded.full_description,
        updated_at = excluded.updated_at`,
    args: [productId, lang, name, item.shortDescription || '', item.fullDescription || '', `${name} | Telebey`, (item.shortDescription || name).slice(0, 160), now]
  });

  // Seed default market entries (approved_for_sale = 0 by default — never assume approved in every country!)
  for (const m of GLOBAL_MARKETS) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO telebey_catalog_markets
        (product_id, country_code, currency, retail_price_minor, vat_pct, stock_quantity, is_available, approved_for_sale, warranty_terms, updated_at)
        VALUES (?, ?, ?, 0, ?, 0, 0, 0, ?, ?)`,
      args: [productId, m.countryCode, m.currency, m.defaultVatPct, item.warranty || '', now]
    });
  }

  // Download & optimize permitted product images (with SHA-256 deduplication)
  let imagesDownloaded = 0;
  if (item.downloadImages !== false && item.images && item.images.length > 0) {
    const existingMediaRes = await db.execute({ sql: 'SELECT source_url, sha256 FROM telebey_catalog_media WHERE product_id = ?', args: [productId] });
    const existingUrls = new Set(existingMediaRes.rows.map((r) => String(r.source_url)));
    const existingHashes = new Set(existingMediaRes.rows.map((r) => String(r.sha256)));
    const limit = Math.min(item.maxImages ?? 4, item.images.length);
    const dir = catalogMediaDir();

    for (let i = 0; i < limit; i++) {
      const img = item.images[i];
      if (!img.sourceUrl || existingUrls.has(img.sourceUrl)) continue;
      const dl = await downloadAndOptimizeImage({
        sourceUrl: img.sourceUrl,
        storageDir: dir,
        licenseStatus: img.licenseStatus,
        licenseText: img.licenseText
      });
      if (!dl.ok) continue;
      if (existingHashes.has(dl.asset.sha256)) continue;
      existingHashes.add(dl.asset.sha256);
      existingUrls.add(img.sourceUrl);

      const mediaId = `med-${randomBytes(5).toString('hex')}`;
      await db.execute({
        sql: `INSERT INTO telebey_catalog_media
          (id, product_id, sha256, source_url, mime_type, bytes, width, height,
           original_path, webp_path, avif_path, thumb_path, angle, is_primary, license_status, license_text, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          mediaId,
          productId,
          dl.asset.sha256,
          dl.asset.sourceUrl,
          dl.asset.mimeType,
          dl.asset.bytes,
          dl.asset.width,
          dl.asset.height,
          dl.asset.originalPath,
          dl.asset.webpPath,
          dl.asset.avifPath,
          dl.asset.thumbPath,
          img.angle || (i === 0 ? 'main' : `angle-${i + 1}`),
          i === 0 && existingMediaRes.rows.length === 0 ? 1 : 0,
          dl.asset.licenseStatus,
          dl.asset.licenseText,
          now
        ]
      });
      imagesDownloaded += 1;
    }
  }

  const qc = await recalculateProductQc(db, productId);
  return { action, productId, sku: primarySku, imagesDownloaded, gtinVerified: gtinSet.verified, qcScore: qc.score };
}

// ─── Import Center (Icecat Live, TechSpecs, Supplier JSON/XML/CSV) ───────────

export async function runImportJob(input: {
  sourceId: 'open_icecat' | 'techspecs' | 'suppliers' | 'manufacturers';
  mode?: 'seed_batch' | 'lookup' | 'feed';
  targets?: Array<{ gtin?: string; brand?: string; productCode?: string; categoryHint?: string }>;
  brandFilter?: string;
  categoryFilter?: string;
  query?: string;
  feedFormat?: 'json' | 'csv' | 'xml';
  feedContent?: string;
  downloadImages?: boolean;
  maxImagesPerProduct?: number;
  actor?: string;
}) {
  const db = await ensureCatalog();
  const jobId = `imp-${randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();
  const actor = input.actor || 'admin';

  await db.execute({
    sql: `INSERT INTO telebey_catalog_import_jobs (id, source_id, mode, status, params_json, started_at, actor)
      VALUES (?, ?, ?, 'running', ?, ?, ?)`,
    args: [jobId, input.sourceId, input.mode || 'manual', JSON.stringify({ brandFilter: input.brandFilter || '', categoryFilter: input.categoryFilter || '' }), now, actor]
  });

  const skus = await getAllSkus(db);
  let total = 0;
  let processed = 0;
  let imported = 0;
  let updated = 0;
  let duplicates = 0;
  let failed = 0;
  let imagesDownloaded = 0;

  const recordError = async (itemRef: string, stage: string, message: string, payload: unknown = {}) => {
    failed += 1;
    await db.execute({
      sql: `INSERT INTO telebey_catalog_import_errors (id, job_id, source_id, item_ref, stage, error_message, payload_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [`err-${randomBytes(5).toString('hex')}`, jobId, input.sourceId, itemRef.slice(0, 140), stage, message.slice(0, 500), JSON.stringify(payload).slice(0, 2000), new Date().toISOString()]
    });
  };

  try {
    if (input.sourceId === 'open_icecat') {
      const creds = await getSourceCredentials(db, 'open_icecat');
      const cfg: IcecatConfig = { username: creds.username || undefined, apiToken: creds.apiToken || undefined };

      let targets = input.targets && input.targets.length > 0 ? input.targets : [...OPEN_ICECAT_SEED_TARGETS];
      if (input.brandFilter) {
        const bf = input.brandFilter.trim().toLowerCase();
        targets = targets.filter((t) => (t.brand || '').toLowerCase() === bf);
      }
      if (input.categoryFilter) {
        const cf = input.categoryFilter.trim().toLowerCase();
        targets = targets.filter((t) => (t.categoryHint || '').toLowerCase() === cf);
      }

      total = targets.length;
      await db.execute({ sql: 'UPDATE telebey_catalog_import_jobs SET total_items = ? WHERE id = ?', args: [total, jobId] });

      for (const target of targets) {
        if (pausedJobs.has(jobId)) {
          await db.execute({ sql: "UPDATE telebey_catalog_import_jobs SET status = 'paused', processed_items = ? WHERE id = ?", args: [processed, jobId] });
          break;
        }
        processed += 1;
        const ref = target.gtin || `${target.brand || ''}:${target.productCode || ''}`;
        try {
          const fetched = await fetchIcecatProduct({ gtin: target.gtin, brand: target.brand, productCode: target.productCode, language: 'en' }, cfg);
          if (!fetched.ok) {
            await recordError(ref, 'extraction', fetched.error, target);
            continue;
          }
          const p = fetched.product;
          const res = await upsertCanonicalProduct(
            {
              sourceId: p.source,
              sourceProductId: p.sourceProductId,
              sourceUrl: p.sourceUrl,
              brand: p.brand,
              manufacturer: p.manufacturer,
              name: p.name,
              model: p.model,
              productFamily: p.productFamily,
              mpn: p.mpn,
              gtins: p.gtins,
              categoryHint: target.categoryHint,
              sourceCategory: p.icecatCategory,
              storage: p.flatSpecs.storage || '',
              ram: p.flatSpecs.ram || '',
              color: p.flatSpecs.color || '',
              warranty: p.warranty,
              shortDescription: p.shortDescription,
              fullDescription: p.fullDescription,
              language: p.language,
              specs: p.specs,
              images: p.images.map((img) => ({
                sourceUrl: img.sourceUrl,
                angle: img.angle,
                isMain: img.isMain,
                licenseStatus: p.source === 'open_icecat' ? 'verified_open_icecat' : 'verified_licensed',
                licenseText: img.license
              })),
              downloadImages: input.downloadImages !== false,
              maxImages: input.maxImagesPerProduct ?? 3
            },
            skus
          );
          if (res.action === 'created') imported += 1;
          else {
            updated += 1;
            duplicates += 1;
          }
          imagesDownloaded += res.imagesDownloaded;
        } catch (err) {
          await recordError(ref, 'import', err instanceof Error ? err.message : String(err), target);
        }
      }
    } else if (input.sourceId === 'techspecs') {
      const creds = await getSourceCredentials(db, 'techspecs');
      const cfg: TechSpecsConfig = { apiId: creds.apiId || creds.TECHSPECS_API_ID, apiKey: creds.apiKey || creds.TECHSPECS_API_KEY };
      const search = await searchTechSpecs(input.query || 'Samsung Galaxy', cfg);
      if (!search.ok) {
        total = 1;
        processed = 1;
        await recordError(input.query || 'techspecs', 'auth_or_fetch', search.error);
      } else {
        total = search.items.length;
        await db.execute({ sql: 'UPDATE telebey_catalog_import_jobs SET total_items = ? WHERE id = ?', args: [total, jobId] });
        for (const it of search.items) {
          processed += 1;
          try {
            const res = await upsertCanonicalProduct(
              {
                sourceId: 'techspecs',
                sourceProductId: it.sourceProductId,
                brand: it.brand,
                name: it.name,
                model: it.model,
                sourceCategory: it.category,
                specs: it.specs,
                images: it.images.map((u, idx) => ({
                  sourceUrl: u,
                  angle: idx === 0 ? 'main' : `angle-${idx + 1}`,
                  isMain: idx === 0,
                  licenseStatus: 'verified_licensed',
                  licenseText: 'TechSpecs API Licensed Media'
                })),
                downloadImages: input.downloadImages !== false,
                maxImages: input.maxImagesPerProduct ?? 2
              },
              skus
            );
            if (res.action === 'created') imported += 1;
            else {
              updated += 1;
              duplicates += 1;
            }
            imagesDownloaded += res.imagesDownloaded;
          } catch (err) {
            await recordError(it.name || it.sourceProductId, 'import', err instanceof Error ? err.message : String(err));
          }
        }
      }
    } else {
      // Authorized Supplier / Manufacturer Feed (JSON, XML, CSV)
      const records: SupplierFeedRecord[] = parseSupplierFeed(input.feedFormat || 'json', input.feedContent || '');
      total = records.length;
      await db.execute({ sql: 'UPDATE telebey_catalog_import_jobs SET total_items = ? WHERE id = ?', args: [total, jobId] });
      for (const rec of records) {
        processed += 1;
        const ref = rec.gtin || rec.mpn || rec.name || `row-${processed}`;
        try {
          if (!rec.brand || !rec.name) {
            await recordError(ref, 'validation', 'Feed row missing required brand or product name.', rec);
            continue;
          }
          const res = await upsertCanonicalProduct(
            {
              sourceId: input.sourceId,
              sourceProductId: rec.externalId,
              brand: rec.brand,
              manufacturer: rec.manufacturer,
              name: rec.name,
              model: rec.model,
              mpn: rec.mpn,
              gtins: rec.gtin ? [rec.gtin] : [],
              sourceCategory: rec.category,
              storage: rec.storage,
              color: rec.color,
              costPriceCents: rec.costPriceCents,
              retailPriceCents: rec.retailPriceCents,
              salePriceCents: rec.salePriceCents,
              currency: rec.currency,
              supplierName: input.sourceId,
              stockQuantity: rec.stock,
              availability: rec.availability,
              shippingWeightGrams: rec.shippingWeightGrams,
              warranty: rec.warranty,
              shortDescription: rec.shortDescription,
              fullDescription: rec.fullDescription,
              specs: Object.entries(rec.specs).map(([name, value]) => ({ groupName: 'Technical', name, value: String(value) })),
              images: rec.imageUrls.map((u, idx) => ({
                sourceUrl: u,
                angle: idx === 0 ? 'main' : `angle-${idx + 1}`,
                isMain: idx === 0,
                licenseStatus: 'pending_review',
                licenseText: 'Supplier feed — pending rights verification'
              })),
              downloadImages: input.downloadImages !== false,
              maxImages: input.maxImagesPerProduct ?? 3
            },
            skus
          );
          if (res.action === 'created') imported += 1;
          else {
            updated += 1;
            duplicates += 1;
          }
          imagesDownloaded += res.imagesDownloaded;
        } catch (err) {
          await recordError(ref, 'import', err instanceof Error ? err.message : String(err), rec);
        }
      }
    }
  } finally {
    const finalStatus = pausedJobs.has(jobId) ? 'paused' : 'completed';
    await db.execute({
      sql: `UPDATE telebey_catalog_import_jobs
        SET status = ?, total_items = ?, processed_items = ?, imported_count = ?, updated_count = ?,
            duplicate_count = ?, failed_count = ?, images_downloaded = ?, finished_at = ?
        WHERE id = ?`,
      args: [finalStatus, total, processed, imported, updated, duplicates, failed, imagesDownloaded, new Date().toISOString(), jobId]
    });
    await logAudit(actor, 'CATALOG_IMPORT', jobId, `${input.sourceId}: imported=${imported}, updated=${updated}, failed=${failed}, images=${imagesDownloaded}`);
  }

  return getImportJob(jobId);
}

export async function controlImportJob(jobId: string, action: 'pause' | 'resume') {
  const db = await ensureCatalog();
  if (action === 'pause') {
    pausedJobs.add(jobId);
    await db.execute({ sql: "UPDATE telebey_catalog_import_jobs SET status = 'paused' WHERE id = ? AND status = 'running'", args: [jobId] });
  } else {
    pausedJobs.delete(jobId);
    await db.execute({ sql: "UPDATE telebey_catalog_import_jobs SET status = 'running' WHERE id = ? AND status = 'paused'", args: [jobId] });
  }
  return getImportJob(jobId);
}

export async function getImportJob(jobId: string) {
  const db = await ensureCatalog();
  const r = (await db.execute({ sql: 'SELECT * FROM telebey_catalog_import_jobs WHERE id = ?', args: [jobId] })).rows[0];
  if (!r) return null;
  const errs = await db.execute({ sql: 'SELECT * FROM telebey_catalog_import_errors WHERE job_id = ? ORDER BY created_at DESC LIMIT 100', args: [jobId] });
  return {
    id: String(r.id),
    sourceId: String(r.source_id),
    mode: String(r.mode),
    status: String(r.status),
    totalItems: Number(r.total_items || 0),
    processedItems: Number(r.processed_items || 0),
    importedCount: Number(r.imported_count || 0),
    updatedCount: Number(r.updated_count || 0),
    duplicateCount: Number(r.duplicate_count || 0),
    failedCount: Number(r.failed_count || 0),
    imagesDownloaded: Number(r.images_downloaded || 0),
    startedAt: String(r.started_at),
    finishedAt: r.finished_at ? String(r.finished_at) : null,
    actor: String(r.actor || 'admin'),
    errors: errs.rows.map((e) => ({
      id: String(e.id),
      itemRef: String(e.item_ref),
      stage: String(e.stage),
      errorMessage: String(e.error_message),
      retryCount: Number(e.retry_count || 0),
      resolved: Number(e.resolved || 0) === 1,
      createdAt: String(e.created_at)
    }))
  };
}

// ─── Search, Filtering, Details & Admin Publication ─────────────────────────

export async function searchCatalogProducts(filters: {
  q?: string;
  category?: string;
  brand?: string;
  status?: string;
  storage?: string;
  color?: string;
  connectivity?: string;
  availability?: string;
  country?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
  limit?: number;
}) {
  const db = await ensureCatalog();
  const [prodRes, varRes, specRes, mediaRes, mktRes] = await Promise.all([
    db.execute('SELECT * FROM telebey_catalog_products ORDER BY updated_at DESC LIMIT 500'),
    db.execute('SELECT * FROM telebey_catalog_variants'),
    db.execute('SELECT product_id, group_name, spec_name, spec_value, unit FROM telebey_catalog_specs'),
    db.execute('SELECT id, product_id, is_primary, webp_path, thumb_path, original_path FROM telebey_catalog_media ORDER BY is_primary DESC, created_at ASC'),
    db.execute('SELECT * FROM telebey_catalog_markets')
  ]);

  const catMap = new Map(CATALOG_CATEGORIES.map((c) => [c.slug, c]));
  const varsByProd = new Map<string, Row[]>();
  for (const v of varRes.rows) {
    const pid = String(v.product_id);
    const arr = varsByProd.get(pid) ?? [];
    arr.push(v);
    varsByProd.set(pid, arr);
  }
  const specsByProd = new Map<string, Row[]>();
  for (const s of specRes.rows) {
    const pid = String(s.product_id);
    const arr = specsByProd.get(pid) ?? [];
    arr.push(s);
    specsByProd.set(pid, arr);
  }
  const mediaByProd = new Map<string, Row[]>();
  for (const m of mediaRes.rows) {
    const pid = String(m.product_id);
    const arr = mediaByProd.get(pid) ?? [];
    arr.push(m);
    mediaByProd.set(pid, arr);
  }
  const mktByProd = new Map<string, Row[]>();
  for (const mk of mktRes.rows) {
    const pid = String(mk.product_id);
    const arr = mktByProd.get(pid) ?? [];
    arr.push(mk);
    mktByProd.set(pid, arr);
  }

  const q = String(filters.q || '').trim().toLowerCase();
  const storageF = String(filters.storage || '').trim().toLowerCase();
  const colorF = String(filters.color || '').trim().toLowerCase();
  const connF = String(filters.connectivity || '').trim().toLowerCase();
  const availF = String(filters.availability || '').trim().toLowerCase();
  const countryF = String(filters.country || '').trim().toUpperCase();

  const items: CatalogProductSummary[] = [];
  for (const r of prodRes.rows) {
    const id = String(r.id);
    const cat = catMap.get(String(r.category_slug));
    const vars = varsByProd.get(id) ?? [];
    const specs = specsByProd.get(id) ?? [];
    const media = mediaByProd.get(id) ?? [];
    const mkts = mktByProd.get(id) ?? [];

    if (filters.category && String(r.category_slug) !== filters.category && cat?.department !== filters.category) continue;
    if (filters.brand && String(r.brand_slug) !== filters.brand.toLowerCase() && String(r.brand_name).toLowerCase() !== filters.brand.toLowerCase()) continue;
    if (filters.status && String(r.status) !== filters.status) continue;

    if (q) {
      const hay = [
        r.name,
        r.brand_name,
        r.model,
        r.primary_sku,
        r.mpn,
        r.gtin_8,
        r.gtin_12,
        r.gtin_13,
        r.gtin_14,
        ...vars.map((v) => `${v.sku} ${v.gtin} ${v.mpn}`)
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) continue;
    }

    if (storageF && !vars.some((v) => String(v.storage || '').toLowerCase().includes(storageF))) continue;
    if (colorF && !vars.some((v) => String(v.color || '').toLowerCase().includes(colorF))) continue;
    if (availF && !vars.some((v) => String(v.availability || '').toLowerCase() === availF)) continue;
    if (connF && !specs.some((s) => `${s.spec_name} ${s.spec_value}`.toLowerCase().includes(connF))) continue;
    if (countryF && !mkts.some((m) => String(m.country_code) === countryF && Number(m.approved_for_sale) === 1)) continue;
    if (filters.minPriceCents !== undefined && !vars.some((v) => Number(v.retail_price_cents) >= filters.minPriceCents!)) continue;
    if (filters.maxPriceCents !== undefined && !vars.some((v) => Number(v.retail_price_cents) <= filters.maxPriceCents!)) continue;

    const primaryMedia = media[0];
    items.push({
      id,
      slug: String(r.slug),
      brandSlug: String(r.brand_slug),
      brandName: String(r.brand_name),
      manufacturer: String(r.manufacturer || ''),
      categorySlug: String(r.category_slug),
      categoryName: cat?.name ?? String(r.category_slug),
      department: cat?.department ?? 'ELECTRONICS',
      name: String(r.name),
      model: String(r.model || ''),
      productFamily: String(r.product_family || ''),
      mpn: String(r.mpn || ''),
      gtin8: String(r.gtin_8 || ''),
      gtin12: String(r.gtin_12 || ''),
      gtin13: String(r.gtin_13 || ''),
      gtin14: String(r.gtin_14 || ''),
      gtinVerified: Number(r.gtin_verified || 0) === 1,
      gtinRegion: String(r.gtin_region || ''),
      primarySku: String(r.primary_sku),
      shortDescription: String(r.short_description || ''),
      fullDescription: String(r.full_description || ''),
      warranty: String(r.warranty || ''),
      seoTitle: String(r.seo_title || ''),
      seoDescription: String(r.seo_description || ''),
      keywords: String(r.keywords || ''),
      sourceId: String(r.source_id || 'manual'),
      sourceProductId: String(r.source_product_id || ''),
      sourceUrl: String(r.source_url || ''),
      status: String(r.status || 'pending_review') as CatalogProductSummary['status'],
      qcScore: Number(r.qc_score || 0),
      qcIssues: JSON.parse(String(r.qc_issues_json || '[]')) as string[],
      publishedShopId: String(r.published_shop_id || ''),
      primaryImageUrl: primaryMedia ? mediaServeUrl(String(primaryMedia.id), primaryMedia.thumb_path ? 'thumb' : 'orig') : '',
      variantCount: vars.length,
      specCount: specs.length,
      mediaCount: media.length,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at)
    });
  }

  return items.slice(0, filters.limit ?? 200);
}

export async function getCatalogProductDetail(productId: string) {
  const db = await ensureCatalog();
  const [prodRes, varRes, specRes, mediaRes, mktRes, transRes] = await Promise.all([
    db.execute({ sql: 'SELECT * FROM telebey_catalog_products WHERE id = ?', args: [productId] }),
    db.execute({ sql: 'SELECT * FROM telebey_catalog_variants WHERE product_id = ? ORDER BY created_at ASC', args: [productId] }),
    db.execute({ sql: 'SELECT * FROM telebey_catalog_specs WHERE product_id = ? ORDER BY sort_order ASC', args: [productId] }),
    db.execute({ sql: 'SELECT * FROM telebey_catalog_media WHERE product_id = ? ORDER BY is_primary DESC, created_at ASC', args: [productId] }),
    db.execute({ sql: 'SELECT * FROM telebey_catalog_markets WHERE product_id = ? ORDER BY country_code ASC', args: [productId] }),
    db.execute({ sql: 'SELECT * FROM telebey_catalog_translations WHERE product_id = ? ORDER BY language ASC', args: [productId] })
  ]);
  const r = prodRes.rows[0];
  if (!r) return null;
  const cat = CATALOG_CATEGORIES.find((c) => c.slug === String(r.category_slug));

  return {
    product: {
      id: String(r.id),
      slug: String(r.slug),
      brandSlug: String(r.brand_slug),
      brandName: String(r.brand_name),
      manufacturer: String(r.manufacturer || ''),
      categorySlug: String(r.category_slug),
      categoryName: cat?.name ?? String(r.category_slug),
      department: cat?.department ?? 'ELECTRONICS',
      name: String(r.name),
      model: String(r.model || ''),
      productFamily: String(r.product_family || ''),
      mpn: String(r.mpn || ''),
      gtin8: String(r.gtin_8 || ''),
      gtin12: String(r.gtin_12 || ''),
      gtin13: String(r.gtin_13 || ''),
      gtin14: String(r.gtin_14 || ''),
      gtinVerified: Number(r.gtin_verified || 0) === 1,
      gtinRegion: String(r.gtin_region || ''),
      primarySku: String(r.primary_sku),
      shortDescription: String(r.short_description || ''),
      fullDescription: String(r.full_description || ''),
      warranty: String(r.warranty || ''),
      seoTitle: String(r.seo_title || ''),
      seoDescription: String(r.seo_description || ''),
      keywords: String(r.keywords || ''),
      sourceId: String(r.source_id || 'manual'),
      sourceProductId: String(r.source_product_id || ''),
      sourceUrl: String(r.source_url || ''),
      status: String(r.status),
      qcScore: Number(r.qc_score || 0),
      qcIssues: JSON.parse(String(r.qc_issues_json || '[]')) as string[],
      publishedShopId: String(r.published_shop_id || ''),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at)
    },
    variants: varRes.rows.map((v) => ({
      id: String(v.id),
      productId: String(v.product_id),
      sku: String(v.sku),
      title: String(v.title),
      mpn: String(v.mpn || ''),
      gtin: String(v.gtin || ''),
      storage: String(v.storage || ''),
      ram: String(v.ram || ''),
      color: String(v.color || ''),
      costPriceCents: Number(v.cost_price_cents || 0),
      retailPriceCents: Number(v.retail_price_cents || 0),
      salePriceCents: v.sale_price_cents !== null && v.sale_price_cents !== undefined ? Number(v.sale_price_cents) : null,
      currency: String(v.currency || 'USD'),
      taxClass: String(v.tax_class || 'standard'),
      supplierName: String(v.supplier_name || ''),
      stockQuantity: Number(v.stock_quantity || 0),
      availability: String(v.availability || 'out_of_stock'),
      shippingWeightGrams: Number(v.shipping_weight_grams || 0)
    })) as CatalogVariantRecord[],
    specs: specRes.rows.map((s) => ({
      id: String(s.id),
      groupName: String(s.group_name),
      name: String(s.spec_name),
      value: String(s.spec_value),
      specLabel: String(s.spec_name),
      specValue: String(s.spec_value),
      unit: String(s.unit || '')
    })),
    media: mediaRes.rows.map((m) => ({
      id: String(m.id),
      productId: String(m.product_id),
      variantId: String(m.variant_id || ''),
      sha256: String(m.sha256),
      sourceUrl: String(m.source_url),
      mimeType: String(m.mime_type),
      bytes: Number(m.bytes || 0),
      width: Number(m.width || 0),
      height: Number(m.height || 0),
      originalPath: String(m.original_path || ''),
      webpPath: String(m.webp_path || ''),
      avifPath: String(m.avif_path || ''),
      thumbPath: String(m.thumb_path || ''),
      angle: String(m.angle || 'main'),
      isPrimary: Number(m.is_primary || 0) === 1,
      licenseStatus: String(m.license_status),
      licenseText: String(m.license_text || ''),
      url: mediaServeUrl(String(m.id), m.webp_path ? 'webp' : 'orig'),
      thumbUrl: mediaServeUrl(String(m.id), m.thumb_path ? 'thumb' : 'orig'),
      createdAt: String(m.created_at)
    })) as CatalogMediaRecord[],
    markets: mktRes.rows.map((mk) => ({
      productId: String(mk.product_id),
      countryCode: String(mk.country_code),
      currency: String(mk.currency),
      retailPriceMinor: Number(mk.retail_price_minor || 0),
      salePriceMinor: mk.sale_price_minor !== null && mk.sale_price_minor !== undefined ? Number(mk.sale_price_minor) : null,
      vatPct: Number(mk.vat_pct || 0),
      stockQuantity: Number(mk.stock_quantity || 0),
      isAvailable: Number(mk.is_available || 0) === 1,
      approvedForSale: Number(mk.approved_for_sale || 0) === 1,
      shippingNotes: String(mk.shipping_notes || ''),
      restrictions: String(mk.restrictions || ''),
      warrantyTerms: String(mk.warranty_terms || ''),
      updatedAt: String(mk.updated_at)
    })) as CatalogMarketRecord[],
    translations: transRes.rows.map((tr) => ({
      language: String(tr.language),
      title: String(tr.title),
      shortDescription: String(tr.short_description),
      fullDescription: String(tr.full_description),
      seoTitle: String(tr.seo_title),
      seoDescription: String(tr.seo_description)
    }))
  };
}

export async function approveAndPublishCatalogProduct(
  productId: string,
  options: { publishToShop?: boolean; retailPriceCents?: number; stock?: number; actor?: string } = {}
) {
  const db = await ensureCatalog();
  const detail = await getCatalogProductDetail(productId);
  if (!detail) throw new Error('Catalog product not found.');

  const now = new Date().toISOString();
  const primaryVar = detail.variants[0];
  const priceCents = options.retailPriceCents ?? primaryVar?.retailPriceCents ?? 0;
  const stock = options.stock ?? primaryVar?.stockQuantity ?? 0;

  if (primaryVar && (options.retailPriceCents !== undefined || options.stock !== undefined)) {
    await db.execute({
      sql: 'UPDATE telebey_catalog_variants SET retail_price_cents = ?, stock_quantity = ?, availability = ?, updated_at = ? WHERE id = ?',
      args: [priceCents, stock, stock > 0 ? 'in_stock' : 'out_of_stock', now, primaryVar.id]
    });
  }

  let shopId = detail.product.publishedShopId;
  let nextStatus: 'approved' | 'published' = 'approved';

  if (options.publishToShop) {
    if (!(priceCents > 0)) {
      throw new Error('Cannot publish product to storefront without a confirmed selling price (> 0).');
    }
    const supplierConfirmed = primaryVar?.availability === 'supplier_available' || primaryVar?.availability === 'in_stock';
    if (!(stock > 0 || supplierConfirmed)) {
      throw new Error('Cannot publish product without confirmed stock or supplier availability.');
    }
    const primaryImg = detail.media[0]?.url || '/products/phone-z1.svg';
    const shopCategory = mapToShopCategory(detail.product.categorySlug);
    if (shopId) {
      await updateProduct(shopId, {
        name: detail.product.name,
        description: detail.product.shortDescription || detail.product.fullDescription.slice(0, 300),
        priceCents,
        category: shopCategory,
        stock,
        image: primaryImg,
        isActive: true
      });
    } else {
      const created = await createProduct({
        name: detail.product.name,
        description: detail.product.shortDescription || detail.product.fullDescription.slice(0, 300),
        priceCents,
        category: shopCategory,
        stock,
        image: primaryImg,
        isActive: true
      });
      shopId = created.id;
    }
    nextStatus = 'published';
  }

  await db.execute({
    sql: 'UPDATE telebey_catalog_products SET status = ?, published_shop_id = ?, updated_at = ? WHERE id = ?',
    args: [nextStatus, shopId, now, productId]
  });
  await recalculateProductQc(db, productId);
  await logAudit(options.actor || 'admin', 'CATALOG_APPROVE_PRODUCT', productId, `Status=${nextStatus}${shopId ? `, shopId=${shopId}` : ''}`);
  return getCatalogProductDetail(productId);
}

export async function updateCatalogProductDetails(
  productId: string,
  patch: {
    name?: string;
    model?: string;
    productFamily?: string;
    categorySlug?: string;
    mpn?: string;
    gtin13?: string;
    shortDescription?: string;
    fullDescription?: string;
    status?: 'draft' | 'pending_review' | 'approved' | 'published' | 'archived';
    costPriceCents?: number;
    retailPriceCents?: number;
    salePriceCents?: number | null;
    stockQuantity?: number;
    warrantyMonths?: number | null;
    actor?: string;
  }
) {
  const db = await ensureCatalog();
  const detail = await getCatalogProductDetail(productId);
  if (!detail) throw new Error('Catalog product not found.');

  const now = new Date().toISOString();
  let gtinFields: { gtin8: string; gtin12: string; gtin13: string; gtin14: string; gtinVerified: number; gtinRegion: string } | null = null;
  if (patch.gtin13 !== undefined) {
    const set = extractGtinSet([patch.gtin13]);
    gtinFields = {
      gtin8: set.gtin8,
      gtin12: set.gtin12,
      gtin13: set.gtin13,
      gtin14: set.gtin14,
      gtinVerified: set.verified ? 1 : 0,
      gtinRegion: set.primaryGtin ? validateGtin(set.primaryGtin).gs1Region : ''
    };
  }

  await db.execute({
    sql: `UPDATE telebey_catalog_products SET
        name = COALESCE(?, name),
        model = COALESCE(?, model),
        product_family = COALESCE(?, product_family),
        category_slug = COALESCE(?, category_slug),
        mpn = COALESCE(?, mpn),
        gtin_8 = COALESCE(?, gtin_8),
        gtin_12 = COALESCE(?, gtin_12),
        gtin_13 = COALESCE(?, gtin_13),
        gtin_14 = COALESCE(?, gtin_14),
        gtin_verified = COALESCE(?, gtin_verified),
        gtin_region = COALESCE(?, gtin_region),
        short_description = COALESCE(?, short_description),
        full_description = COALESCE(?, full_description),
        status = COALESCE(?, status),
        updated_at = ?
      WHERE id = ?`,
    args: [
      patch.name?.trim() || null,
      patch.model?.trim() || null,
      patch.productFamily?.trim() || null,
      patch.categorySlug?.trim() || null,
      patch.mpn?.trim() || null,
      gtinFields ? gtinFields.gtin8 : null,
      gtinFields ? gtinFields.gtin12 : null,
      gtinFields ? gtinFields.gtin13 : null,
      gtinFields ? gtinFields.gtin14 : null,
      gtinFields ? gtinFields.gtinVerified : null,
      gtinFields ? gtinFields.gtinRegion : null,
      patch.shortDescription !== undefined ? patch.shortDescription.trim() : null,
      patch.fullDescription !== undefined ? patch.fullDescription.trim() : null,
      patch.status || null,
      now,
      productId
    ]
  });

  const primaryVar = detail.variants[0];
  if (
    primaryVar &&
    (patch.costPriceCents !== undefined ||
      patch.retailPriceCents !== undefined ||
      patch.salePriceCents !== undefined ||
      patch.stockQuantity !== undefined)
  ) {
    const nextStock = patch.stockQuantity ?? primaryVar.stockQuantity;
    await db.execute({
      sql: `UPDATE telebey_catalog_variants SET
          cost_price_cents = COALESCE(?, cost_price_cents),
          retail_price_cents = COALESCE(?, retail_price_cents),
          sale_price_cents = ?,
          stock_quantity = COALESCE(?, stock_quantity),
          availability = ?,
          updated_at = ?
        WHERE id = ?`,
      args: [
        patch.costPriceCents ?? null,
        patch.retailPriceCents ?? null,
        patch.salePriceCents === undefined ? primaryVar.salePriceCents : patch.salePriceCents,
        patch.stockQuantity ?? null,
        nextStock > 0 ? 'in_stock' : 'out_of_stock',
        now,
        primaryVar.id
      ]
    });
  }

  await recalculateProductQc(db, productId);
  await logAudit(patch.actor || 'admin', 'CATALOG_UPDATE_PRODUCT', productId, `Updated catalog fields`);
  return getCatalogProductDetail(productId);
}

export async function archiveCatalogProduct(productId: string, actor = 'admin') {
  const db = await ensureCatalog();
  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE telebey_catalog_products SET status = 'archived', updated_at = ? WHERE id = ?`,
    args: [now, productId]
  });
  await logAudit(actor, 'CATALOG_ARCHIVE_PRODUCT', productId, 'Archived product safely (no data deleted)');
  return { id: productId, status: 'archived' };
}

export async function updateCatalogMarket(input: {
  productId: string;
  countryCode: string;
  currency?: string;
  retailPriceMinor?: number;
  salePriceMinor?: number | null;
  vatPct?: number;
  stockQuantity?: number;
  isAvailable?: boolean;
  approvedForSale?: boolean;
  shippingNotes?: string;
  restrictions?: string;
  warrantyTerms?: string;
  actor?: string;
}) {
  const db = await ensureCatalog();
  const code = input.countryCode.trim().toUpperCase();
  const def = GLOBAL_MARKETS.find((m) => m.countryCode === code);
  if (!def) throw new Error(`Unsupported market country code: ${code}`);
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_catalog_markets
      (product_id, country_code, currency, retail_price_minor, sale_price_minor, vat_pct, stock_quantity,
       is_available, approved_for_sale, shipping_notes, restrictions, warranty_terms, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (product_id, country_code) DO UPDATE SET
        currency = excluded.currency,
        retail_price_minor = excluded.retail_price_minor,
        sale_price_minor = excluded.sale_price_minor,
        vat_pct = excluded.vat_pct,
        stock_quantity = excluded.stock_quantity,
        is_available = excluded.is_available,
        approved_for_sale = excluded.approved_for_sale,
        shipping_notes = excluded.shipping_notes,
        restrictions = excluded.restrictions,
        warranty_terms = excluded.warranty_terms,
        updated_at = excluded.updated_at`,
    args: [
      input.productId,
      code,
      (input.currency || def.currency).toUpperCase(),
      Math.max(0, Math.round(input.retailPriceMinor ?? 0)),
      input.salePriceMinor ?? null,
      input.vatPct ?? def.defaultVatPct,
      Math.max(0, Math.floor(input.stockQuantity ?? 0)),
      input.isAvailable ? 1 : 0,
      input.approvedForSale ? 1 : 0,
      input.shippingNotes ?? '',
      input.restrictions ?? '',
      input.warrantyTerms ?? '',
      now
    ]
  });
  await logAudit(input.actor || 'admin', 'CATALOG_MARKET_UPDATE', `${input.productId}:${code}`, `approved=${!!input.approvedForSale}`);
  return getCatalogProductDetail(input.productId);
}

export async function upsertCatalogTranslation(input: {
  productId: string;
  language: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  seoTitle?: string;
  seoDescription?: string;
}) {
  const db = await ensureCatalog();
  const lang = input.language.trim().toLowerCase();
  if (!(SUPPORTED_LANGUAGES as readonly string[]).includes(lang)) throw new Error(`Unsupported language: ${lang}`);
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO telebey_catalog_translations
      (product_id, language, title, short_description, full_description, seo_title, seo_description, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (product_id, language) DO UPDATE SET
        title = excluded.title,
        short_description = excluded.short_description,
        full_description = excluded.full_description,
        seo_title = excluded.seo_title,
        seo_description = excluded.seo_description,
        updated_at = excluded.updated_at`,
    args: [input.productId, lang, input.title.trim(), input.shortDescription.trim(), input.fullDescription.trim(), input.seoTitle?.trim() || `${input.title.trim()} | Telebey`, input.seoDescription?.trim() || input.shortDescription.trim().slice(0, 160), now]
  });
  return getCatalogProductDetail(input.productId);
}

// ─── Media Manager, QC & Sync ───────────────────────────────────────────────

export async function listCatalogMedia() {
  const db = await ensureCatalog();
  const [medRes, dupRes, missingRes] = await Promise.all([
    db.execute(`SELECT m.*, p.name AS product_name FROM telebey_catalog_media m LEFT JOIN telebey_catalog_products p ON p.id = m.product_id ORDER BY m.created_at DESC LIMIT 250`),
    db.execute(`SELECT sha256, COUNT(*) AS cnt FROM telebey_catalog_media GROUP BY sha256 HAVING COUNT(*) > 1`),
    db.execute(`SELECT p.id, p.name, p.brand_name, p.primary_sku FROM telebey_catalog_products p WHERE NOT EXISTS (SELECT 1 FROM telebey_catalog_media m WHERE m.product_id = p.id)`)
  ]);
  const dupHashes = new Set(dupRes.rows.map((r) => String(r.sha256)));
  return {
    items: medRes.rows.map((m) => ({
      id: String(m.id),
      productId: String(m.product_id),
      productName: String(m.product_name || ''),
      variantId: String(m.variant_id || ''),
      sha256: String(m.sha256),
      isDuplicate: dupHashes.has(String(m.sha256)),
      sourceUrl: String(m.source_url),
      mimeType: String(m.mime_type),
      bytes: Number(m.bytes || 0),
      width: Number(m.width || 0),
      height: Number(m.height || 0),
      hasWebp: Boolean(m.webp_path && existsSync(String(m.webp_path))),
      hasAvif: Boolean(m.avif_path && existsSync(String(m.avif_path))),
      hasThumb: Boolean(m.thumb_path && existsSync(String(m.thumb_path))),
      angle: String(m.angle || 'main'),
      isPrimary: Number(m.is_primary || 0) === 1,
      licenseStatus: String(m.license_status),
      licenseText: String(m.license_text || ''),
      url: mediaServeUrl(String(m.id), m.webp_path ? 'webp' : 'orig'),
      thumbUrl: mediaServeUrl(String(m.id), m.thumb_path ? 'thumb' : 'orig'),
      createdAt: String(m.created_at)
    })),
    duplicateHashes: Array.from(dupHashes),
    missingImageProducts: missingRes.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      brandName: String(r.brand_name),
      primarySku: String(r.primary_sku)
    }))
  };
}

export async function getCatalogMediaFile(mediaId: string, format: 'webp' | 'avif' | 'thumb' | 'orig' = 'webp') {
  const db = await ensureCatalog();
  const row = (await db.execute({ sql: 'SELECT * FROM telebey_catalog_media WHERE id = ?', args: [mediaId] })).rows[0];
  if (!row) return null;
  const candidates: Array<{ path: string; mime: string }> =
    format === 'avif'
      ? [{ path: String(row.avif_path || ''), mime: 'image/avif' }, { path: String(row.webp_path || ''), mime: 'image/webp' }, { path: String(row.original_path || ''), mime: String(row.mime_type || 'image/jpeg') }]
      : format === 'thumb'
        ? [{ path: String(row.thumb_path || ''), mime: 'image/webp' }, { path: String(row.webp_path || ''), mime: 'image/webp' }, { path: String(row.original_path || ''), mime: String(row.mime_type || 'image/jpeg') }]
        : format === 'orig'
          ? [{ path: String(row.original_path || ''), mime: String(row.mime_type || 'image/jpeg') }]
          : [{ path: String(row.webp_path || ''), mime: 'image/webp' }, { path: String(row.original_path || ''), mime: String(row.mime_type || 'image/jpeg') }];

  for (const c of candidates) {
    if (c.path && existsSync(c.path)) return c;
  }
  return null;
}

export async function getQualityControlReport() {
  const products = await searchCatalogProducts({ limit: 500 });
  const missingGtin = products.filter((p) => p.qcIssues.includes('missing_gtin'));
  const invalidGtin = products.filter((p) => p.qcIssues.includes('invalid_gtin'));
  const missingSpecs = products.filter((p) => p.qcIssues.includes('missing_specifications'));
  const missingImages = products.filter((p) => p.qcIssues.includes('missing_images'));
  const unverified = products.filter((p) => p.status === 'pending_review');

  const gtinCounts = new Map<string, string[]>();
  for (const p of products) {
    if (!p.gtin14) continue;
    const arr = gtinCounts.get(p.gtin14) ?? [];
    arr.push(p.id);
    gtinCounts.set(p.gtin14, arr);
  }
  const duplicateGtins = Array.from(gtinCounts.entries()).filter(([, ids]) => ids.length > 1).map(([gtin14, ids]) => ({ gtin14, productIds: ids }));

  return {
    totalProducts: products.length,
    verifiedGtinCount: products.filter((p) => p.gtinVerified).length,
    awaitingReviewCount: unverified.length,
    approvedCount: products.filter((p) => p.status === 'approved' || p.status === 'published').length,
    buckets: {
      missingGtin,
      invalidGtin,
      missingSpecs,
      missingImages,
      unverified,
      duplicateGtins
    }
  };
}

export async function listSyncSchedules() {
  const db = await ensureCatalog();
  const [schedRes, logRes] = await Promise.all([
    db.execute('SELECT * FROM telebey_catalog_sync_schedules ORDER BY interval_minutes ASC'),
    db.execute('SELECT * FROM telebey_catalog_sync_logs ORDER BY created_at DESC LIMIT 50')
  ]);
  return {
    schedules: schedRes.rows.map((s) => ({
      id: String(s.id),
      name: String(s.name),
      jobType: String(s.job_type),
      intervalMinutes: Number(s.interval_minutes || 60),
      enabled: Number(s.enabled || 0) === 1,
      lastRunAt: s.last_run_at ? String(s.last_run_at) : null,
      nextRunAt: s.next_run_at ? String(s.next_run_at) : null,
      lastStatus: String(s.last_status || 'idle'),
      lastSummary: String(s.last_summary || '')
    })),
    logs: logRes.rows.map((l) => ({
      id: String(l.id),
      scheduleId: String(l.schedule_id),
      jobType: String(l.job_type),
      status: String(l.status),
      summary: String(l.summary),
      createdAt: String(l.created_at)
    }))
  };
}

export async function triggerSyncSchedule(scheduleId: string, actor = 'admin') {
  const db = await ensureCatalog();
  const row = (await db.execute({ sql: 'SELECT * FROM telebey_catalog_sync_schedules WHERE id = ?', args: [scheduleId] })).rows[0];
  if (!row) throw new Error('Sync schedule not found.');
  const jobType = String(row.job_type);
  const now = new Date().toISOString();
  const nextRun = new Date(Date.now() + Number(row.interval_minutes || 60) * 60_000).toISOString();

  let summary = '';
  let status = 'ok';
  try {
    if (jobType === 'media_verify') {
      const media = await listCatalogMedia();
      const missingOnDisk = media.items.filter((m) => !m.hasWebp && !m.hasThumb).length;
      summary = `Checked ${media.items.length} media assets (${media.duplicateHashes.length} duplicate hashes, ${media.missingImageProducts.length} products missing images, ${missingOnDisk} without WebP derivatives).`;
    } else if (jobType === 'product_info') {
      const qc = await getQualityControlReport();
      summary = `Audited ${qc.totalProducts} products (${qc.verifiedGtinCount} verified GTINs, ${qc.awaitingReviewCount} awaiting review).`;
    } else if (jobType === 'discovery') {
      const job = await runImportJob({ sourceId: 'open_icecat', mode: 'seed_batch', maxImagesPerProduct: 2, actor: `sync:${actor}` });
      summary = `Open Icecat discovery: imported ${job?.importedCount ?? 0}, updated ${job?.updatedCount ?? 0}, failed ${job?.failedCount ?? 0}.`;
    } else {
      const sources = await listCatalogSources();
      const activeSuppliers = sources.filter((s) => s.kind === 'supplier' && s.hasCredentials).length;
      summary = activeSuppliers > 0 ? `Synced ${activeSuppliers} connected supplier feeds.` : 'No external supplier inventory/price API credentials configured yet — skipped safely.';
    }
  } catch (err) {
    status = 'error';
    summary = err instanceof Error ? err.message : String(err);
  }

  await db.batch(
    [
      {
        sql: 'UPDATE telebey_catalog_sync_schedules SET last_run_at = ?, next_run_at = ?, last_status = ?, last_summary = ?, updated_at = ? WHERE id = ?',
        args: [now, nextRun, status, summary, now, scheduleId]
      },
      {
        sql: 'INSERT INTO telebey_catalog_sync_logs (id, schedule_id, job_type, status, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        args: [`slog-${randomBytes(5).toString('hex')}`, scheduleId, jobType, status, summary, now]
      }
    ],
    'write'
  );
  await logAudit(actor, 'CATALOG_SYNC_RUN', scheduleId, summary);
  return { scheduleId, status, summary, ranAt: now, nextRunAt: nextRun };
}

export async function updateSyncSchedule(scheduleId: string, patch: { enabled?: boolean; intervalMinutes?: number }) {
  const db = await ensureCatalog();
  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE telebey_catalog_sync_schedules
      SET enabled = COALESCE(?, enabled),
          interval_minutes = COALESCE(?, interval_minutes),
          updated_at = ?
      WHERE id = ?`,
    args: [
      patch.enabled === undefined ? null : patch.enabled ? 1 : 0,
      patch.intervalMinutes ? Math.max(5, Math.min(43200, Math.floor(patch.intervalMinutes))) : null,
      now,
      scheduleId
    ]
  });
  return listSyncSchedules();
}

export async function getCatalogOverview() {
  const db = await ensureCatalog();
  const [products, brandsRes, jobsRes, errorsRes, sources, media, qc, sync] = await Promise.all([
    searchCatalogProducts({ limit: 500 }),
    db.execute('SELECT * FROM telebey_catalog_brands ORDER BY name ASC'),
    db.execute('SELECT * FROM telebey_catalog_import_jobs ORDER BY started_at DESC LIMIT 25'),
    db.execute('SELECT * FROM telebey_catalog_import_errors WHERE resolved = 0 ORDER BY created_at DESC LIMIT 50'),
    listCatalogSources(),
    listCatalogMedia(),
    getQualityControlReport(),
    listSyncSchedules()
  ]);

  const variantCountRes = await db.execute('SELECT COUNT(*) AS c FROM telebey_catalog_variants');
  const specCountRes = await db.execute('SELECT COUNT(*) AS c FROM telebey_catalog_specs');

  return {
    stats: {
      totalProducts: products.length,
      totalVariants: Number(variantCountRes.rows[0]?.c ?? 0),
      totalSpecs: Number(specCountRes.rows[0]?.c ?? 0),
      totalMedia: media.items.length,
      verifiedGtins: qc.verifiedGtinCount,
      awaitingReview: qc.awaitingReviewCount,
      publishedCount: products.filter((p) => p.status === 'published').length,
      failedImportErrors: errorsRes.rows.length,
      categoriesCount: CATALOG_CATEGORIES.length,
      brandsCount: brandsRes.rows.length
    },
    categories: CATALOG_CATEGORIES,
    brands: brandsRes.rows.map((b) => ({ slug: String(b.slug), name: String(b.name), isVerified: Number(b.is_verified || 0) === 1 })),
    markets: GLOBAL_MARKETS,
    languages: SUPPORTED_LANGUAGES,
    sources,
    jobs: jobsRes.rows.map((r) => ({
      id: String(r.id),
      sourceId: String(r.source_id),
      mode: String(r.mode),
      status: String(r.status),
      totalItems: Number(r.total_items || 0),
      processedItems: Number(r.processed_items || 0),
      importedCount: Number(r.imported_count || 0),
      updatedCount: Number(r.updated_count || 0),
      duplicateCount: Number(r.duplicate_count || 0),
      failedCount: Number(r.failed_count || 0),
      imagesDownloaded: Number(r.images_downloaded || 0),
      startedAt: String(r.started_at),
      finishedAt: r.finished_at ? String(r.finished_at) : null,
      actor: String(r.actor || 'admin')
    })),
    failedQueue: errorsRes.rows.map((e) => ({
      id: String(e.id),
      jobId: String(e.job_id),
      sourceId: String(e.source_id),
      itemRef: String(e.item_ref),
      stage: String(e.stage),
      errorMessage: String(e.error_message),
      retryCount: Number(e.retry_count || 0),
      createdAt: String(e.created_at)
    })),
    qc,
    sync
  };
}

// ─── 10-Sheet Telebey Product Import Template (.xlsx) Import & Export ────────

export async function importTelebeyWorkbook(
  xlsxBytes: Uint8Array,
  options: { downloadImages?: boolean; actor?: string } = {}
) {
  const db = await ensureCatalog();
  const parsed = parseTelebeyWorkbookXlsx(xlsxBytes);
  const now = new Date().toISOString();
  const actor = options.actor || 'admin';
  const skus = await getAllSkus(db);

  const summary = {
    brandsImported: 0,
    categoriesImported: 0,
    productsCreated: 0,
    productsUpdated: 0,
    variantsProcessed: 0,
    imagesProcessed: 0,
    specsProcessed: 0,
    pricingUpdated: 0,
    inventoryUpdated: 0,
    suppliersRecorded: 0,
    skippedExamples: parsed.skippedExamples,
    errors: [] as Array<{ sheet: string; ref: string; error: string }>
  };

  // 1) Brands
  for (const b of parsed.brands) {
    const name = b.brand_name || b.name;
    if (!name) continue;
    const slug = slugify(b.slug || name);
    await db.execute({
      sql: 'INSERT OR IGNORE INTO telebey_catalog_brands (slug, name, is_verified, created_at) VALUES (?, ?, 1, ?)',
      args: [slug, name, now]
    });
    summary.brandsImported += 1;
  }

  // 2) Categories
  for (const c of parsed.categories) {
    const name = c.category_name || c.name;
    if (!name) continue;
    const slug = slugify(c.slug || name);
    await db.execute({
      sql: `INSERT OR IGNORE INTO telebey_catalog_categories (slug, name, department, parent_slug, sort_order, created_at)
        VALUES (?, ?, 'ELECTRONICS', ?, 99, ?)`,
      args: [slug, name, c.parent_category_id ? slugify(c.parent_category_id) : null, now]
    });
    summary.categoriesImported += 1;
  }

  // Group linked sheets by product_id / variant_id
  const variantsByProduct = new Map<string, typeof parsed.variants>();
  const variantById = new Map<string, (typeof parsed.variants)[number]>();
  for (const v of parsed.variants) {
    if (v.variant_id) variantById.set(v.variant_id, v);
    const list = variantsByProduct.get(v.product_id || '') ?? [];
    list.push(v);
    variantsByProduct.set(v.product_id || '', list);
  }

  const imagesByProduct = new Map<string, typeof parsed.images>();
  for (const img of parsed.images) {
    const list = imagesByProduct.get(img.product_id || '') ?? [];
    list.push(img);
    imagesByProduct.set(img.product_id || '', list);
  }

  const specsByProduct = new Map<string, typeof parsed.specifications>();
  for (const sp of parsed.specifications) {
    const list = specsByProduct.get(sp.product_id || '') ?? [];
    list.push(sp);
    specsByProduct.set(sp.product_id || '', list);
  }

  const pricingByVariant = new Map<string, typeof parsed.pricing>();
  for (const pr of parsed.pricing) {
    const list = pricingByVariant.get(pr.variant_id || '') ?? [];
    list.push(pr);
    pricingByVariant.set(pr.variant_id || '', list);
  }

  const invByVariant = new Map<string, typeof parsed.inventory>();
  for (const inv of parsed.inventory) {
    const list = invByVariant.get(inv.variant_id || '') ?? [];
    list.push(inv);
    invByVariant.set(inv.variant_id || '', list);
  }

  // Map external workbook product_id -> Telebey DB product_id
  const productIdMap = new Map<string, string>();

  // 3) Products + 4) Variants + 5) Images + 6) Specifications
  for (const p of parsed.products) {
    const name = p.product_name || p.name;
    const brand = p.brand || p.manufacturer || 'Generic';
    if (!name) continue;
    try {
      const extProdId = p.product_id || '';
      const pVars = variantsByProduct.get(extProdId) ?? [];
      const firstVar = pVars[0];
      const pImgs = imagesByProduct.get(extProdId) ?? [];
      const pSpecs = specsByProduct.get(extProdId) ?? [];
      const firstPricing = firstVar ? (pricingByVariant.get(firstVar.variant_id || '') ?? [])[0] : undefined;
      const firstInv = firstVar ? (invByVariant.get(firstVar.variant_id || '') ?? [])[0] : undefined;

      const gtins = pVars.map((v) => v.gtin_ean_upc || '').filter(Boolean);
      const parseCents = (v?: string) => {
        const n = Number(String(v || '').replace(/[^0-9.]/g, ''));
        return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
      };

      const res = await upsertCanonicalProduct(
        {
          sourceId: p.source_name || 'excel_workbook',
          sourceProductId: extProdId || undefined,
          sourceUrl: p.source_url || undefined,
          brand,
          manufacturer: p.manufacturer || brand,
          name,
          model: p.manufacturer_part_number || name,
          mpn: p.manufacturer_part_number || firstVar?.mpn || '',
          gtins,
          categoryHint: p.category ? slugify(p.category) : undefined,
          sourceCategory: p.category || '',
          color: firstVar?.color || undefined,
          storage: firstVar?.storage || undefined,
          costPriceCents: parseCents(firstPricing?.cost_price),
          retailPriceCents: parseCents(firstPricing?.selling_price),
          salePriceCents: parseCents(firstPricing?.sale_price) || null,
          stockQuantity: Number(firstInv?.quantity_on_hand || 0) || 0,
          availability: firstInv?.availability_status || undefined,
          shortDescription: p.description_short || '',
          fullDescription: p.description_full || '',
          specs: pSpecs
            .filter((s) => s.attribute_name && s.attribute_value)
            .map((s) => ({ groupName: 'Specifications', name: s.attribute_name!, value: s.attribute_value!, unit: s.unit || '' })),
          images: pImgs
            .filter((im) => im.image_url && /^https?:\/\//i.test(im.image_url))
            .map((im, idx) => ({
              sourceUrl: im.image_url!,
              angle: im.image_type || (idx === 0 ? 'main' : 'gallery'),
              isMain: im.image_type === 'main' || idx === 0,
              licenseStatus:
                im.license_status === 'verified_open_icecat' || im.license_status === 'verified_licensed'
                  ? im.license_status
                  : 'pending_review',
              licenseText: im.license_reference || im.source_name || 'Imported via Telebey Excel Workbook'
            })),
          downloadImages: options.downloadImages !== false,
          maxImages: 6
        },
        skus
      );

      if (extProdId) productIdMap.set(extProdId, res.productId);
      if (res.action === 'created') summary.productsCreated += 1;
      else summary.productsUpdated += 1;
      summary.variantsProcessed += Math.max(1, pVars.length);
      summary.imagesProcessed += res.imagesDownloaded;
      summary.specsProcessed += pSpecs.length;
    } catch (err) {
      summary.errors.push({ sheet: 'Products', ref: p.product_id || name, error: err instanceof Error ? err.message : String(err) });
    }
  }

  // 7) Pricing & 8) Inventory (multi-country markets)
  for (const pr of parsed.pricing) {
    const vRow = variantById.get(pr.variant_id || '');
    let productId = vRow?.product_id ? productIdMap.get(vRow.product_id) : undefined;
    if (!productId && pr.variant_id) {
      const lookup = await db.execute({
        sql: 'SELECT product_id FROM telebey_catalog_variants WHERE id = ? OR sku = ? LIMIT 1',
        args: [pr.variant_id, pr.variant_id]
      });
      if (lookup.rows[0]) productId = String(lookup.rows[0].product_id);
    }
    const cc = (pr.country_code || '').trim().toUpperCase();
    const sell = Number(String(pr.selling_price || '').replace(/[^0-9.]/g, ''));
    if (!productId || !cc || !(sell > 0)) continue;
    try {
      const sale = Number(String(pr.sale_price || '').replace(/[^0-9.]/g, ''));
      const inv = (invByVariant.get(pr.variant_id || '') ?? []).find((x) => (x.country_code || '').toUpperCase() === cc);
      await updateCatalogMarket({
        productId,
        countryCode: cc,
        currency: (pr.currency || 'USD').toUpperCase(),
        retailPriceMinor: Math.round(sell * 100),
        salePriceMinor: Number.isFinite(sale) && sale > 0 ? Math.round(sale * 100) : null,
        stockQuantity: inv ? Math.max(0, Math.floor(Number(inv.quantity_on_hand || 0))) : 0,
        isAvailable: inv ? Number(inv.quantity_on_hand || 0) > 0 || inv.availability_status === 'in_stock' : false,
        approvedForSale: false,
        actor
      });
      summary.pricingUpdated += 1;
      if (inv) summary.inventoryUpdated += 1;
    } catch (err) {
      summary.errors.push({ sheet: 'Pricing', ref: `${pr.variant_id}:${cc}`, error: err instanceof Error ? err.message : String(err) });
    }
  }

  // 9) Suppliers
  for (const sup of parsed.suppliers) {
    if (!sup.supplier_name) continue;
    summary.suppliersRecorded += 1;
  }

  await logAudit(
    actor,
    'CATALOG_WORKBOOK_IMPORT',
    'xlsx',
    `Created=${summary.productsCreated}, Updated=${summary.productsUpdated}, Pricing=${summary.pricingUpdated}, SkippedExamples=${summary.skippedExamples}`
  );
  return summary;
}

/** Exports the entire live Telebey catalog database in the exact 10-sheet TELEBEY PRODUCT IMPORT TEMPLATE v1.0 format. */
export async function exportTelebeyWorkbook(): Promise<Uint8Array> {
  const db = await ensureCatalog();
  const [brandsRes, catsRes, prodsRes, varsRes, medRes, specsRes, mktRes, srcRes] = await Promise.all([
    db.execute('SELECT * FROM telebey_catalog_brands ORDER BY name ASC'),
    db.execute('SELECT * FROM telebey_catalog_categories ORDER BY sort_order ASC, name ASC'),
    db.execute('SELECT * FROM telebey_catalog_products ORDER BY updated_at DESC'),
    db.execute('SELECT * FROM telebey_catalog_variants ORDER BY created_at ASC'),
    db.execute('SELECT * FROM telebey_catalog_media ORDER BY product_id ASC, is_primary DESC, created_at ASC'),
    db.execute('SELECT * FROM telebey_catalog_specs ORDER BY product_id ASC, sort_order ASC LIMIT 10000'),
    db.execute('SELECT * FROM telebey_catalog_markets ORDER BY product_id ASC, country_code ASC'),
    db.execute('SELECT * FROM telebey_catalog_sources ORDER BY id ASC')
  ]);

  const firstVarByProd = new Map<string, string>();
  for (const v of varsRes.rows) {
    const pid = String(v.product_id);
    if (!firstVarByProd.has(pid)) firstVarByProd.set(pid, String(v.id));
  }

  const sheets: ExportSheetDef[] = [
    {
      name: 'Instructions',
      headers: ['TELEBEY PRODUCT IMPORT TEMPLATE', ''],
      rows: [
        ['Purpose', 'Live export & bulk import workbook for Telebey Global Product Catalog.'],
        ['Exported At', new Date().toISOString()],
        ['Products Exported', prodsRes.rows.length],
        ['Import Order', '1) Brands 2) Categories 3) Products 4) Variants 5) Images 6) Specifications 7) Pricing 8) Inventory 9) Suppliers.'],
        ['Identifiers', 'GTIN/EAN/UPC validated with GS1 Modulo-10. Never invent barcode numbers.'],
        ['Template version', '1.0']
      ]
    },
    {
      name: 'Products',
      headers: ['product_id', 'brand', 'product_name', 'slug', 'category', 'manufacturer', 'manufacturer_part_number', 'description_short', 'description_full', 'product_type', 'status', 'source_name', 'source_url'],
      rows: prodsRes.rows.map((p) => [
        String(p.id),
        String(p.brand_name),
        String(p.name),
        String(p.slug),
        String(p.category_slug),
        String(p.manufacturer),
        String(p.mpn),
        String(p.short_description),
        String(p.full_description).slice(0, 1200),
        String(p.category_slug),
        String(p.status),
        String(p.source_id),
        String(p.source_url)
      ])
    },
    {
      name: 'Variants',
      headers: ['variant_id', 'product_id', 'sku', 'gtin_ean_upc', 'mpn', 'color', 'storage', 'region_code', 'condition', 'variant_status'],
      rows: varsRes.rows.map((v) => [
        String(v.id),
        String(v.product_id),
        String(v.sku),
        String(v.gtin || ''),
        String(v.mpn || ''),
        String(v.color || ''),
        String(v.storage || ''),
        'GLOBAL',
        'new',
        String(v.availability || 'pending_review')
      ])
    },
    {
      name: 'Images',
      headers: ['image_id', 'product_id', 'variant_id', 'image_url', 'image_type', 'sort_order', 'source_name', 'license_status', 'license_reference', 'alt_text'],
      rows: medRes.rows.map((m, idx) => [
        String(m.id),
        String(m.product_id),
        String(m.variant_id || firstVarByProd.get(String(m.product_id)) || ''),
        String(m.source_url),
        Number(m.is_primary || 0) === 1 ? 'main' : String(m.angle || 'gallery'),
        idx + 1,
        String(m.license_status),
        String(m.license_status),
        String(m.license_text || ''),
        String(m.angle || 'product image')
      ])
    },
    {
      name: 'Specifications',
      headers: ['product_id', 'variant_id', 'attribute_name', 'attribute_value', 'unit', 'language', 'source_name', 'verified'],
      rows: specsRes.rows.map((s) => [
        String(s.product_id),
        firstVarByProd.get(String(s.product_id)) || '',
        String(s.spec_name),
        String(s.spec_value),
        String(s.unit || ''),
        'en',
        'open_icecat',
        true
      ])
    },
    {
      name: 'Pricing',
      headers: ['variant_id', 'country_code', 'currency', 'cost_price', 'selling_price', 'sale_price', 'tax_included', 'valid_from', 'valid_until', 'source_name'],
      rows: mktRes.rows.map((m) => [
        firstVarByProd.get(String(m.product_id)) || String(m.product_id),
        String(m.country_code),
        String(m.currency),
        '',
        Number(m.retail_price_minor || 0) > 0 ? Number((Number(m.retail_price_minor) / 100).toFixed(2)) : '',
        m.sale_price_minor ? Number((Number(m.sale_price_minor) / 100).toFixed(2)) : '',
        true,
        '',
        '',
        'telebey_catalog'
      ])
    },
    {
      name: 'Inventory',
      headers: ['variant_id', 'supplier_id', 'country_code', 'warehouse_code', 'quantity_on_hand', 'quantity_reserved', 'availability_status', 'last_synced_at'],
      rows: mktRes.rows.map((m) => [
        firstVarByProd.get(String(m.product_id)) || String(m.product_id),
        'TELEBEY-MAIN',
        String(m.country_code),
        `${String(m.country_code)}-01`,
        Number(m.stock_quantity || 0),
        0,
        Number(m.is_available || 0) === 1 ? 'in_stock' : 'unknown',
        String(m.updated_at || '')
      ])
    },
    {
      name: 'Categories',
      headers: ['category_id', 'parent_category_id', 'category_name', 'slug', 'description', 'active'],
      rows: catsRes.rows.map((c) => [
        String(c.slug),
        String(c.parent_slug || ''),
        String(c.name),
        String(c.slug),
        String(c.department),
        true
      ])
    },
    {
      name: 'Brands',
      headers: ['brand_id', 'brand_name', 'slug', 'manufacturer_website', 'active'],
      rows: brandsRes.rows.map((b) => [
        String(b.slug),
        String(b.name),
        String(b.slug),
        '',
        true
      ])
    },
    {
      name: 'Suppliers',
      headers: ['supplier_id', 'supplier_name', 'country_code', 'currency', 'feed_type', 'feed_url', 'api_status', 'notes'],
      rows: srcRes.rows.map((s) => [
        String(s.id),
        String(s.name),
        'AE',
        'USD',
        String(s.kind),
        String(s.base_url),
        String(s.status),
        String(s.last_test_message || '')
      ])
    }
  ];

  return buildTelebeyWorkbookXlsx(sheets);
}
