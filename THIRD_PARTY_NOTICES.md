# Third-Party Notices

This repository (`ArabicDiraco` / **Telebey Platform**) uses the following third-party open-source packages and data-source APIs for the Telebey Global Electronics & Telecommunications Product Catalog.

## Runtime & Build Dependencies (Installed)

| Component | Repository / Source | License | Usage in Telebey Global Catalog |
| --- | --- | --- | --- |
| **sharp** | `https://github.com/lovell/sharp` | Apache-2.0 | Official product image inspection, WebP & AVIF conversion, and 360px thumbnail generation (`integrations/media/mediaPipeline.ts`). |
| **@libsql/client** | `https://github.com/tursodatabase/libsql-client-ts` | MIT | Non-destructive SQLite/libSQL database client powering all `telebey_catalog_*` tables. |
| **SvelteKit** | `https://github.com/sveltejs/kit` | MIT | Backend Core API & Telebey storefront runtime (`apps/telebey`). |
| **Nuxt 3** | `https://github.com/nuxt/nuxt` | MIT | Telebey Admin Panel frontend and server proxy (`apps/admin`). |
| **lucide-vue-next** | `https://github.com/lucide-icons/lucide` | ISC | Admin panel UI icons. |

## Evaluated Reference Repositories (No Source Code Copied)

| Repository | Audited Commit | License | Attribution & Compliance Note |
| --- | --- | --- | --- |
| `https://github.com/vendurehq/vendure` | `562e611d41e7` | GPLv3 / Vendure Commercial License (VCL) | Evaluated for multi-channel PIM domain design only. **Zero source code copied or linked**, avoiding GPLv3 copyleft obligations. |
| `https://github.com/saleor/saleor` | `30e96205b5ec` | BSD-3-Clause | Evaluated for product/variant/channel pricing patterns only. No Python/Django code imported. |
| `https://github.com/IcecatNV/magento-extension` | `3d74f552b132` | MIT | Reference for Open Icecat Live JSON API endpoint schema (`GeneralInfo`, `FeaturesGroups`, `Gallery`). Clean TypeScript implementation authored in `integrations/icecat/client.ts`. |
| `https://github.com/cralcubo/icecat-importer` | `120a15f8f6d7` | None (All Rights Reserved) | Audited and **rejected** for code reuse due to missing OSS license and inactivity since 2017. |
| `https://github.com/droppjs/Dropp` | `c56779a14f3f` | MIT | Reference for TypeScript media ingestion workflow; implemented natively in `integrations/media/mediaPipeline.ts`. |

## External Product Data Sources

- **Open Icecat** (`https://icecat.biz` / `https://live.icecat.biz/api`): Used under the Open Icecat Content License for Open Icecat participating brands. Every imported record stores `source_name`, `source_product_id`, `source_url`, `license_status`, and `license_text`.
- **GS1 GTIN Standard** (`https://www.gs1.org`): Modulo-10 check-digit verification and GS1 Digital Link URI formatting implemented per public GS1 General Specifications.
- **TechSpecs API** (`https://techspecs.io`): Official authenticated connector ready in `integrations/techspecs/client.ts`; requires operator-supplied API credentials before live queries.
