# Source & Data Licenses

## Software Licenses

- **Apache-2.0**: `sharp` (`lovell/sharp`) — permissive, commercial use permitted, patent grant included, requires NOTICE/attribution preservation.
- **MIT**: `@libsql/client`, SvelteKit, Nuxt 3, `IcecatNV/magento-extension` (reference only), `droppjs/Dropp` (reference only) — permissive, commercial use permitted.
- **BSD-3-Clause**: `saleor/saleor` (architectural reference only) — permissive, commercial use permitted.
- **ISC**: `lucide-vue-next` — permissive, commercial use permitted.
- **GPLv3 / Commercial (Excluded)**: `vendurehq/vendure` — **not copied or linked** in this repository.
- **Unlicensed (Excluded)**: `cralcubo/icecat-importer` — **not copied or linked** in this repository.

## Product Data & Image Rights Policy

1. **Open Icecat Data & Official Product Images (`license_status = 'open_icecat'`)**:
   - Sourced via the official Open Icecat Live JSON API (`https://live.icecat.biz/api`).
   - Only Open Icecat sponsoring/open-catalog brands are returned by the public `openIcecat-live` endpoint. Commercial redistribution of Full Icecat non-sponsoring brands requires a paid Full Icecat subscription entered in **Admin → Global Catalog → Data Sources → Open Icecat**.
2. **TechSpecs API (`license_status = 'licensed_supplier'`)**:
   - Requires a registered TechSpecs API key (`TECHSPECS_API_ID` + `TECHSPECS_API_KEY`). No scraping or unauthorized endpoints are used.
3. **Authorized Supplier Feeds (`license_status = 'licensed_supplier'`)**:
   - JSON, XML, and CSV feeds must originate from authorized distributors/suppliers with commercial resale and media rights.
4. **Strict Anti-Fabrication & Image Provenance Controls**:
   - Every image stored in `telebey_catalog_media` preserves `source_url`, `license_status`, `license_text`, `sha256`, original dimensions, and byte size.
   - Stock images are never substituted as official product photography.
   - Products missing verified GTINs, specifications, or licensed media remain in `pending_review` until manually verified by an administrator.
   - Multi-country `approved_for_sale` defaults to `false` across all 8 markets (`SA`, `AE`, `NL`, `DE`, `FR`, `ES`, `GB`, `US`) until explicitly reviewed and enabled per country.
