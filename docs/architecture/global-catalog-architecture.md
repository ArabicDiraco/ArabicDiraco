# Telebey Global Product Catalog (PIM) Architecture

## Overview

The Telebey Global Product Catalog extends the existing Telebey Core (`apps/telebey`) and Telebey Admin Panel (`apps/admin`) with a complete electronics & telecommunications Product Information Management (PIM) engine without replacing or resetting any existing tables, storefront products (`/shop`), or authentication controls.

## High-Level Component Map

```text
Admin Panel (apps/admin — Nuxt 3 on admin.telebey.com)
  └─ /telebey/catalog → GlobalCatalogWorkspace.vue (7 PIM modules) + preserved Shop/Stores/Countries tabs
        │ (Signed HMAC adminLink + Diraco Admin Bearer + WebAuthn/TOTP second step)
        ▼
Telebey Core Backend (apps/telebey — SvelteKit Node on telebey.com)
  ├─ /api/telebey/catalog/{overview,products,products/[id],sources,imports,media,media/[id],qc,markets,sync}
  ├─ /api/v1/catalog (Versioned public/partner catalog search API, OpenAPI 3.1 documented)
  ├─ src/lib/server/catalog/categories.ts (5 departments, 43 categories, 17 brands, 8 markets, 6 languages)
  ├─ src/lib/server/catalog/schema.ts (Non-destructive migrations for 14 telebey_catalog_* tables + 12 indexes)
  └─ src/lib/server/catalog/store.ts (12-stage idempotent import pipeline, QC, markets, publish-to-shop bridge)
        │
        ▼
Modular /integrations/ Layer
  ├─ integrations/icecat/client.ts          (Open Icecat & Full Icecat Live JSON API)
  ├─ integrations/techspecs/client.ts       (TechSpecs v4 API)
  ├─ integrations/gs1/gtin.ts               (GS1 Modulo-10 GTIN-8/12/13/14 + Digital Link)
  ├─ integrations/suppliers/feedConnector.ts (JSON / XML / CSV authorized supplier feeds)
  ├─ integrations/media/mediaPipeline.ts    (Image download + SHA-256 dedupe + sharp WebP/AVIF/360px thumb)
  └─ integrations/product-import/sku.ts     (Deterministic Telebey SKU generator)
```

## Database Schema (Non-Destructive Additive Migration)

All 14 tables use `CREATE TABLE IF NOT EXISTS` and never touch existing `telebey_products`, `telebey_orders`, `telebey_plans`, or customer tables:

1. `telebey_catalog_categories` — 5 departments (`ELECTRONICS`, `AUDIO`, `ACCESSORIES`, `CONNECTIVITY`, `SMART HOME`), 43 categories.
2. `telebey_catalog_brands` — 17 verified manufacturer brands (Apple, Samsung, Google, Sony, Xiaomi, OnePlus, Lenovo, HP, Dell, ASUS, JBL, Bose, Garmin, TP-Link, Netgear, Anker, Huawei) plus dynamic additions.
3. `telebey_catalog_sources` — Configured sources (`open_icecat`, `techspecs`, `gs1`, `manufacturers`, `suppliers`) with AES-256-GCM encrypted credentials (`vault.ts`).
4. `telebey_catalog_products` — Canonical master product record (brand, manufacturer, MPN, GTIN-8/12/13/14, `gtin_verified`, `gs1_prefix`, `primary_sku`, QC score/issues, status, `published_shop_id`).
5. `telebey_catalog_variants` — Variant-level SKU, color, storage, RAM, cost/retail/sale pricing, stock, availability, warranty.
6. `telebey_catalog_specs` — Structured specification rows grouped by technical domain (Display, Processor, Camera, Battery, Connectivity, Dimensions, etc.).
7. `telebey_catalog_media` — Local/S3-ready media registry with SHA-256 hash, original/WebP/AVIF/360px thumbnail paths, dimensions, angle, `source_url`, `license_status`, and `license_text`.
8. `telebey_catalog_markets` — Per-country commercial & compliance settings (`SA/SAR`, `AE/AED`, `NL/DE/FR/ES EUR`, `GB/GBP`, `US/USD`), VAT %, stock, `approved_for_sale` (defaults `0`).
9. `telebey_catalog_translations` — Multi-language (`en`, `ar`, `nl`, `fr`, `de`, `es`) titles, descriptions, and SEO metadata.
10. `telebey_catalog_import_jobs` — Job lifecycle tracking (`running`, `paused`, `completed`, `failed`), progress counters, and audit actor.
11. `telebey_catalog_import_errors` — Failed import queue with stage, item reference, error message, and retry count.
12. `telebey_catalog_sync_schedules` — 5 configurable schedules (15m inventory, 60m pricing, daily product info, daily discovery, weekly media verification).
13. `telebey_catalog_sync_logs` — Execution history and audit trail for all sync runs.
14. `telebey_catalog_sku_sequence` — Collision-safe SKU uniqueness reservation ledger.

## 12-Stage Idempotent Import Pipeline

1. Source fetch (Open Icecat Live / TechSpecs / Authorized Supplier Feed)
2. Brand & category normalization (maps raw categories into the 43 Telebey categories)
3. GS1 GTIN extraction & Modulo-10 check-digit verification
4. Duplicate detection (matches by GTIN-14, brand+MPN, or source ID)
5. Deterministic Telebey SKU generation (`TELE-<BRAND>-<MODEL>-<STORAGE>-<COLOR>`)
6. Canonical product upsert (preserves existing manual overrides & published link)
7. Variant creation / synchronization
8. Structured technical specification upsert
9. Official image download + SHA-256 deduplication
10. `sharp` WebP, AVIF, and 360px thumbnail generation + license metadata persistence
11. Multi-country market rows initialization (`approved_for_sale = 0`) + English/SEO translation seed
12. Automated Quality Control scoring (`qc_score` 0–100 + `qc_issues` list) & audit logging
