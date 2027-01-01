# Catalog Connectors & Integration Modules (`/integrations/`)

Every external data-source integration is isolated under `/integrations/` as a pure TypeScript module with zero direct database coupling.

## Module Reference

### 1. Open Icecat Live API (`integrations/icecat/client.ts`)
- **Endpoint:** `https://live.icecat.biz/api`
- **Public Access:** Verified working with `UserName=openIcecat-live` for Open Icecat sponsoring brands (Samsung, Sony, TP-Link, Lenovo, HP, Dell, ASUS, Xiaomi, JBL, Garmin, Philips, LG, etc.).
- **Lookup Methods:** `GTIN` (EAN/UPC), or `Brand` + `ProductCode` (MPN), with language selection (`en`, `ar`, `nl`, `fr`, `de`, `es`).
- **Extracted Data:** Canonical title, brand, MPN, all GTINs, marketing summary, full description (HTML-sanitized), all `FeaturesGroups` technical specs, primary high-res image, and full `Gallery` angles.

### 2. TechSpecs API (`integrations/techspecs/client.ts`)
- **Endpoint:** `https://api.techspecs.io/v4`
- **Authentication:** Requires `TECHSPECS_API_ID` and `TECHSPECS_API_KEY` (stored encrypted via Admin → Data Sources or environment variables).
- **Behavior Without Credentials:** Honestly reports `credentials_required` and never fabricates responses.

### 3. GS1 GTIN Validation (`integrations/gs1/gtin.ts`)
- **Capabilities:**
  - Validates GTIN-8, GTIN-12 (UPC-A), GTIN-13 (EAN-13), and GTIN-14 using the official GS1 Modulo-10 check-digit algorithm.
  - Normalizes valid codes to canonical 14-digit GTIN-14 for cross-source deduplication.
  - Decodes GS1 company prefix region hints and generates standard GS1 Digital Link URIs (`https://id.gs1.org/01/<gtin14>`).

### 4. Authorized Supplier Feed Connector (`integrations/suppliers/feedConnector.ts`)
- **Supported Formats:** JSON arrays/objects, CSV / Excel-exported CSV (RFC 4180 quoted fields), and XML `<product>` / `<item>` feeds.
- **Field Mapping:** Automatically normalizes `brand`, `name`, `mpn`, `gtin`/`ean`/`upc`, `cost_price`, `retail_price`, `stock`, `color`, `storage`, `image`, and `warranty_months`.

### 5. Media Pipeline (`integrations/media/mediaPipeline.ts`)
- **Safety:** Enforces `http`/`https` only, rejects private/SSRF targets, enforces content-type `image/*` and max 15 MB download limit.
- **Deduplication:** Computes SHA-256 hash on the raw downloaded buffer before writing derivatives.
- **Optimization:** Uses `sharp` (Apache-2.0) to generate:
  - High-quality `.webp` (quality 84)
  - High-efficiency `.avif` (quality 62)
  - 360px square-fit `.thumb.webp` (quality 80)
  - Graceful fallback to original image if `sharp` native bindings are unavailable in a constrained runtime.

### 6. Deterministic Telebey SKU Generator (`integrations/product-import/sku.ts`)
- Format: `TELE-<BRAND3>-<MODEL5>-<STORAGE>-<COLOR>` (e.g. `TELE-APL-IP16P-256-NAT`, `TELE-SAM-S928B-256-BLK`).
- Collision-safe against existing SKUs in the database (`-2`, `-3`, … suffix if needed).
