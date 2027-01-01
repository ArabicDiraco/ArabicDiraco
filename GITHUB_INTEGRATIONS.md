# GitHub Open-Source Integrations & Architectural Evaluation

This document records the live audit of all candidate GitHub repositories evaluated for the **Telebey Global Electronics & Telecommunications Product Catalog**, the architectural decisions made, and how each module is integrated cleanly inside the existing Telebey monorepo.

## Audited Repositories

| Repository | Language | Stars | Last Push | Audited SHA | License | Classification |
| --- | --- | ---: | --- | --- | --- | --- |
| [vendurehq/vendure](https://github.com/vendurehq/vendure) | TypeScript | 8,676 | 2026-12-31 | `562e611d41e7` | **GPLv3 / VCL** | Reference only (architecture patterns; no code copied due to GPLv3) |
| [saleor/saleor](https://github.com/saleor/saleor) | Python | 23,705 | 2026-12-28 | `30e96205b5ec` | **BSD-3-Clause** | Reference only (Python stack incompatible with Node/SvelteKit/libSQL core) |
| [IcecatNV/magento-extension](https://github.com/IcecatNV/magento-extension) | PHP | 2 | 2023-11-28 | `3d74f552b132` | **MIT** | API contract reference for `integrations/icecat/client.ts` |
| [cralcubo/icecat-importer](https://github.com/cralcubo/icecat-importer) | Java | 10 | 2017-02-28 | `120a15f8f6d7` | **None** | Rejected (unlicensed & unmaintained since 2017) |
| [droppjs/Dropp](https://github.com/droppjs/Dropp) | TypeScript | 0 | 2026-11-01 | `c56779a14f3f` | **MIT** | Media pipeline pattern reference for `integrations/media/mediaPipeline.ts` |
| [lovell/sharp](https://github.com/lovell/sharp) | Node.js / C++ | 32,979 | 2026-12-31 | `c9234b9b5c8a` | **Apache-2.0** | **Directly integrated** for WebP, AVIF & 360px thumbnail optimization |

## Why Unified Native PIM Inside Telebey Won Over Standalone Vendure / Saleor

1. **Single Unified Platform Requirement:** Telebey already runs a unified TypeScript core (`apps/telebey` SvelteKit + libSQL + AES-256-GCM vault) and unified Nuxt 3 Admin Panel (`apps/admin`).
2. **License Safety:** Vendure's Community Edition is licensed under **GPLv3** (commercial use without open-sourcing requires a paid Vendure Commercial License). Implementing Vendure's conceptual multi-channel PIM domain natively in TypeScript avoids GPLv3 entanglement entirely.
3. **Production Footprint:** Telebey's primary AWS Singapore EC2 server runs with ~907 MiB RAM. Running a separate NestJS+PostgreSQL (Vendure) or Django+PostgreSQL+Celery (Saleor) stack would cause memory pressure and split customer/order/catalog state across two databases.
4. **Reusable `/integrations/` Architecture:** All data-source connectors live in clean, standalone TypeScript modules under `/integrations/`:
   - `integrations/icecat/client.ts` — Open Icecat & Full Icecat Live JSON API connector
   - `integrations/techspecs/client.ts` — TechSpecs v4 authenticated API connector
   - `integrations/gs1/gtin.ts` — GS1 Modulo-10 GTIN-8/12/13/14 validator, country prefix decoder, and Digital Link URI generator
   - `integrations/suppliers/feedConnector.ts` — Authorized supplier JSON, XML, and CSV feed parser/normalizer
   - `integrations/media/mediaPipeline.ts` — Official image downloader, SHA-256 deduplicator, and `sharp` WebP/AVIF/thumb optimizer
   - `integrations/product-import/sku.ts` — Deterministic collision-safe Telebey SKU generator (`TELE-APL-IP16P-256-NAT`)
   - `integrations/product-import/pipeline.ts` — Unified barrel exports for the 12-stage import pipeline
