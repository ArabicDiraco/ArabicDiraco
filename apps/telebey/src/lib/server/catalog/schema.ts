/**
 * Telebey Global Product Catalog — Versioned Non-Destructive Database Schema & Migrations
 * Preserves existing telebey_products and all customer tables untouched.
 */

import type { Client } from '@libsql/client';
import { CATALOG_CATEGORIES, MANUFACTURER_BRANDS } from './categories';

const DEFAULT_SOURCES = [
  {
    id: 'open_icecat',
    name: 'Open Icecat Live API',
    kind: 'icecat',
    website: 'https://icecat.biz',
    endpoint: 'https://live.icecat.biz/api',
    licenseType: 'Open Icecat Sponsoring Brands License',
    enabled: 1,
    status: 'connected',
    requiredFields: ['username (default: openIcecat-live)', 'apiToken (optional for Full Icecat)']
  },
  {
    id: 'techspecs',
    name: 'TechSpecs API',
    kind: 'techspecs',
    website: 'https://techspecs.io',
    endpoint: 'https://api.techspecs.io/v4',
    licenseType: 'Commercial API Subscription',
    enabled: 0,
    status: 'credentials_required',
    requiredFields: ['TECHSPECS_API_ID', 'TECHSPECS_API_KEY']
  },
  {
    id: 'gs1_gtin',
    name: 'GS1 GTIN & Digital Link Verification',
    kind: 'gs1',
    website: 'https://www.gs1.org',
    endpoint: 'https://id.gs1.org',
    licenseType: 'GS1 General Specifications (Modulo-10 Check Digit + Verified by GS1 API optional)',
    enabled: 1,
    status: 'connected',
    requiredFields: ['GS1_VERIFIED_API_KEY (optional for Verified by GS1 registry lookup)']
  },
  {
    id: 'manufacturers',
    name: 'Authorized Manufacturer Feeds',
    kind: 'manufacturer',
    website: 'https://telebey.com',
    endpoint: 'JSON / XML / CSV authorized feeds',
    licenseType: 'Manufacturer Commercial Partner Rights',
    enabled: 1,
    status: 'ready_for_feed',
    requiredFields: ['Authorized brand feed URL or manual JSON/XML/CSV upload']
  },
  {
    id: 'suppliers',
    name: 'Wholesale Electronics Suppliers',
    kind: 'supplier',
    website: 'https://telebey.com',
    endpoint: 'REST / JSON / XML / CSV / Webhook',
    licenseType: 'Authorized Distributor Feed Agreement',
    enabled: 1,
    status: 'ready_for_feed',
    requiredFields: ['Supplier feed URL, API key, or CSV/JSON/XML upload']
  }
] as const;

const DEFAULT_SCHEDULES = [
  { id: 'sync_inventory', name: 'Supplier Inventory Sync', jobType: 'inventory', intervalMinutes: 15, enabled: 1 },
  { id: 'sync_prices', name: 'Supplier Price Sync', jobType: 'prices', intervalMinutes: 60, enabled: 1 },
  { id: 'sync_product_info', name: 'Product Specification Enrichment', jobType: 'product_info', intervalMinutes: 1440, enabled: 1 },
  { id: 'sync_discovery', name: 'New Product Discovery', jobType: 'discovery', intervalMinutes: 1440, enabled: 0 },
  { id: 'sync_media_verify', name: 'Media & License Integrity Verification', jobType: 'media_verify', intervalMinutes: 10080, enabled: 1 }
] as const;

export async function runCatalogMigrations(db: Client): Promise<void> {
  await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS telebey_catalog_migrations (
        version TEXT PRIMARY KEY,
        description TEXT NOT NULL,
        applied_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_categories (
        slug TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        department TEXT NOT NULL,
        parent_slug TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_brands (
        slug TEXT PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        website TEXT NOT NULL DEFAULT '',
        logo_url TEXT NOT NULL DEFAULT '',
        is_verified INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_products (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        brand_slug TEXT NOT NULL,
        brand_name TEXT NOT NULL,
        manufacturer TEXT NOT NULL DEFAULT '',
        category_slug TEXT NOT NULL,
        name TEXT NOT NULL,
        model TEXT NOT NULL DEFAULT '',
        product_family TEXT NOT NULL DEFAULT '',
        mpn TEXT NOT NULL DEFAULT '',
        gtin_8 TEXT NOT NULL DEFAULT '',
        gtin_12 TEXT NOT NULL DEFAULT '',
        gtin_13 TEXT NOT NULL DEFAULT '',
        gtin_14 TEXT NOT NULL DEFAULT '',
        gtin_verified INTEGER NOT NULL DEFAULT 0,
        gtin_region TEXT NOT NULL DEFAULT '',
        primary_sku TEXT UNIQUE NOT NULL,
        short_description TEXT NOT NULL DEFAULT '',
        full_description TEXT NOT NULL DEFAULT '',
        warranty TEXT NOT NULL DEFAULT '',
        seo_title TEXT NOT NULL DEFAULT '',
        seo_description TEXT NOT NULL DEFAULT '',
        keywords TEXT NOT NULL DEFAULT '',
        source_id TEXT NOT NULL DEFAULT 'manual',
        source_product_id TEXT NOT NULL DEFAULT '',
        source_url TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending_review',
        qc_score INTEGER NOT NULL DEFAULT 0,
        qc_issues_json TEXT NOT NULL DEFAULT '[]',
        published_shop_id TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_variants (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        sku TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        mpn TEXT NOT NULL DEFAULT '',
        gtin TEXT NOT NULL DEFAULT '',
        storage TEXT NOT NULL DEFAULT '',
        ram TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '',
        cost_price_cents INTEGER NOT NULL DEFAULT 0,
        retail_price_cents INTEGER NOT NULL DEFAULT 0,
        sale_price_cents INTEGER,
        currency TEXT NOT NULL DEFAULT 'USD',
        tax_class TEXT NOT NULL DEFAULT 'standard',
        supplier_name TEXT NOT NULL DEFAULT '',
        stock_quantity INTEGER NOT NULL DEFAULT 0,
        availability TEXT NOT NULL DEFAULT 'out_of_stock',
        shipping_weight_grams INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_specs (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        group_name TEXT NOT NULL DEFAULT 'General',
        spec_name TEXT NOT NULL,
        spec_value TEXT NOT NULL,
        unit TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_media (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        variant_id TEXT NOT NULL DEFAULT '',
        sha256 TEXT NOT NULL,
        source_url TEXT NOT NULL,
        mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
        bytes INTEGER NOT NULL DEFAULT 0,
        width INTEGER NOT NULL DEFAULT 0,
        height INTEGER NOT NULL DEFAULT 0,
        original_path TEXT NOT NULL DEFAULT '',
        webp_path TEXT NOT NULL DEFAULT '',
        avif_path TEXT NOT NULL DEFAULT '',
        thumb_path TEXT NOT NULL DEFAULT '',
        angle TEXT NOT NULL DEFAULT 'main',
        is_primary INTEGER NOT NULL DEFAULT 0,
        license_status TEXT NOT NULL DEFAULT 'pending_review',
        license_text TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_markets (
        product_id TEXT NOT NULL,
        country_code TEXT NOT NULL,
        currency TEXT NOT NULL,
        retail_price_minor INTEGER NOT NULL DEFAULT 0,
        sale_price_minor INTEGER,
        vat_pct REAL NOT NULL DEFAULT 0,
        stock_quantity INTEGER NOT NULL DEFAULT 0,
        is_available INTEGER NOT NULL DEFAULT 0,
        approved_for_sale INTEGER NOT NULL DEFAULT 0,
        shipping_notes TEXT NOT NULL DEFAULT '',
        restrictions TEXT NOT NULL DEFAULT '',
        warranty_terms TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (product_id, country_code)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_translations (
        product_id TEXT NOT NULL,
        language TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        short_description TEXT NOT NULL DEFAULT '',
        full_description TEXT NOT NULL DEFAULT '',
        seo_title TEXT NOT NULL DEFAULT '',
        seo_description TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (product_id, language)
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_sources (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL,
        website TEXT NOT NULL DEFAULT '',
        endpoint TEXT NOT NULL DEFAULT '',
        license_type TEXT NOT NULL DEFAULT '',
        enabled INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'not_configured',
        credentials_sealed TEXT NOT NULL DEFAULT '',
        required_fields_json TEXT NOT NULL DEFAULT '[]',
        last_checked_at TEXT,
        last_error TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_import_jobs (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'manual',
        status TEXT NOT NULL DEFAULT 'queued',
        total_items INTEGER NOT NULL DEFAULT 0,
        processed_items INTEGER NOT NULL DEFAULT 0,
        imported_count INTEGER NOT NULL DEFAULT 0,
        updated_count INTEGER NOT NULL DEFAULT 0,
        duplicate_count INTEGER NOT NULL DEFAULT 0,
        failed_count INTEGER NOT NULL DEFAULT 0,
        images_downloaded INTEGER NOT NULL DEFAULT 0,
        params_json TEXT NOT NULL DEFAULT '{}',
        started_at TEXT NOT NULL,
        finished_at TEXT,
        actor TEXT NOT NULL DEFAULT 'admin'
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_import_errors (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        source_id TEXT NOT NULL,
        item_ref TEXT NOT NULL,
        stage TEXT NOT NULL,
        error_message TEXT NOT NULL,
        payload_json TEXT NOT NULL DEFAULT '{}',
        retry_count INTEGER NOT NULL DEFAULT 0,
        resolved INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_sync_schedules (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        job_type TEXT NOT NULL,
        interval_minutes INTEGER NOT NULL DEFAULT 60,
        enabled INTEGER NOT NULL DEFAULT 1,
        last_run_at TEXT,
        next_run_at TEXT,
        last_status TEXT NOT NULL DEFAULT 'idle',
        last_summary TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS telebey_catalog_sync_logs (
        id TEXT PRIMARY KEY,
        schedule_id TEXT NOT NULL,
        job_type TEXT NOT NULL,
        status TEXT NOT NULL,
        summary TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`
    ],
    'write'
  );

  await db.batch(
    [
      'CREATE INDEX IF NOT EXISTS idx_cat_prod_brand ON telebey_catalog_products (brand_slug)',
      'CREATE INDEX IF NOT EXISTS idx_cat_prod_category ON telebey_catalog_products (category_slug)',
      'CREATE INDEX IF NOT EXISTS idx_cat_prod_status ON telebey_catalog_products (status)',
      'CREATE INDEX IF NOT EXISTS idx_cat_prod_gtin13 ON telebey_catalog_products (gtin_13)',
      'CREATE INDEX IF NOT EXISTS idx_cat_prod_gtin14 ON telebey_catalog_products (gtin_14)',
      'CREATE INDEX IF NOT EXISTS idx_cat_prod_mpn ON telebey_catalog_products (mpn)',
      'CREATE INDEX IF NOT EXISTS idx_cat_var_prod ON telebey_catalog_variants (product_id)',
      'CREATE INDEX IF NOT EXISTS idx_cat_var_gtin ON telebey_catalog_variants (gtin)',
      'CREATE INDEX IF NOT EXISTS idx_cat_specs_prod ON telebey_catalog_specs (product_id)',
      'CREATE INDEX IF NOT EXISTS idx_cat_media_prod ON telebey_catalog_media (product_id)',
      'CREATE INDEX IF NOT EXISTS idx_cat_media_sha ON telebey_catalog_media (sha256)',
      'CREATE INDEX IF NOT EXISTS idx_cat_errors_job ON telebey_catalog_import_errors (job_id, resolved)'
    ],
    'write'
  );

  const now = new Date().toISOString();

  // Seed categories idempotently
  for (const c of CATALOG_CATEGORIES) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO telebey_catalog_categories (slug, name, department, parent_slug, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`,
      args: [c.slug, c.name, c.department, c.parentSlug, c.sortOrder, now]
    });
  }

  // Seed core manufacturer brands idempotently
  for (const b of MANUFACTURER_BRANDS) {
    const slug = b.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await db.execute({
      sql: `INSERT OR IGNORE INTO telebey_catalog_brands (slug, name, is_verified, created_at) VALUES (?, ?, 1, ?)`,
      args: [slug, b, now]
    });
  }

  // Seed default data sources idempotently
  for (const s of DEFAULT_SOURCES) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO telebey_catalog_sources
        (id, name, kind, website, endpoint, license_type, enabled, status, required_fields_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [s.id, s.name, s.kind, s.website, s.endpoint, s.licenseType, s.enabled, s.status, JSON.stringify(s.requiredFields), now]
    });
  }

  // Seed synchronization schedules idempotently
  for (const sc of DEFAULT_SCHEDULES) {
    const nextRun = new Date(Date.now() + sc.intervalMinutes * 60_000).toISOString();
    await db.execute({
      sql: `INSERT OR IGNORE INTO telebey_catalog_sync_schedules
        (id, name, job_type, interval_minutes, enabled, next_run_at, last_status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'idle', ?)`,
      args: [sc.id, sc.name, sc.jobType, sc.intervalMinutes, sc.enabled, nextRun, now]
    });
  }

  await db.execute({
    sql: `INSERT OR IGNORE INTO telebey_catalog_migrations (version, description, applied_at)
      VALUES ('2027_01_01_001_global_catalog', 'Create Telebey Global Product Catalog, PIM, Media, Markets, Sources, Import Jobs & Sync tables', ?)`,
    args: [now]
  });
}
