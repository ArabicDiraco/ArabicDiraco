# Open-Source Repository & License Evaluation Report

Audit date: **2027-01-01** (verified directly via GitHub REST API).

## Evaluation Matrix

| Repository | License (Verified) | Maintenance | Security / Compliance Decision |
| --- | --- | --- | --- |
| `vendurehq/vendure` | GPLv3 / Vendure Commercial License (VCL) | Active (`2026-12-31`, 8,676★) | **Not integrated directly.** GPLv3 copyleft applies to commercial deployments without a VCL license; also requires separate NestJS + PostgreSQL infrastructure. Multi-channel PIM concepts adopted cleanly in native TypeScript. |
| `saleor/saleor` | BSD-3-Clause | Active (`2026-12-28`, 23,705★) | **Not integrated directly.** Permissive license, but Python/Django/PostgreSQL stack would split the existing Node/TypeScript/libSQL platform. Variant & channel pricing model used as architectural reference. |
| `IcecatNV/magento-extension` | MIT | Moderate (`2023-11-28`, 2★) | **API mapping reference.** MIT license permits reference; PHP Magento module cannot run in Node.js, so its Open Icecat Live JSON response mapping was cleanly implemented in `integrations/icecat/client.ts`. |
| `cralcubo/icecat-importer` | None (`NONE`) | Unmaintained (`2017-02-28`, 10★) | **Rejected.** No open-source license file exists (All Rights Reserved by default) and unmaintained for 9+ years. Zero code copied. |
| `droppjs/Dropp` | MIT | Active (`2026-11-01`) | **Pattern reference.** MIT license; media ingestion & lifecycle concepts implemented natively with SHA-256 deduplication and `sharp` derivatives. |
| `lovell/sharp` | Apache-2.0 | Active (`2026-12-31`, 32,979★) | **Integrated.** Already part of `apps/telebey`; provides native libvips WebP, AVIF, and thumbnail optimization. |

## Compliance Summary

- Zero GPL/AGPL/unlicensed source code has been copied into the Telebey repository.
- All runtime libraries used by the Global Catalog are permissive (MIT, Apache-2.0, ISC).
- Every imported media asset and product record retains its upstream source and commercial license tag.
