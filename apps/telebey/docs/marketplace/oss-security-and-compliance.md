# Open-Source Evaluation, Security Assessment, Regulatory Gap Analysis & Rollout Plan

## 1. Open-Source Evaluation Matrix

| Project | Repository | License | Telebey Decision |
|---|---|---|---|
| **Kong Gateway** | `Kong/kong` | Apache-2.0 (OSS) | **Reused (Already Integrated)** — edge routing, rate limits, and tenant/supplier ingress (`infra/kong/`). |
| **Temporal** | `temporalio/temporal` | MIT | **Scale-Out Target** — durable multi-day supplier KYB & bulk order settlement sagas. |
| **Kill Bill** | `killbill/killbill` | Apache-2.0 | **Reference Only** — Java/MySQL heavyweight runtime; Telebey's native double-entry ledger already handles multi-currency settlement cleanly without duplicate billing engines. |
| **Lago** | `getlago/lago` | AGPL-3.0 (OSS) / Commercial | **Not Adopted for Embedded SaaS** — AGPL network-copyleft risk for external white-label/marketplace billing. |
| **Hyperswitch** | `juspay/hyperswitch` | Apache-2.0 | **Optional Future Payment Router** — complements Telebey's existing 8-gateway SAQ-A Payment Orchestrator for high-volume multi-acquirer failover. |
| **OpenTelemetry Collector** | `open-telemetry/opentelemetry-collector` | Apache-2.0 | **Ready for Integration** — distributed request tracing across supplier connectors and webhooks. |
| **Metabase** | `metabase/metabase` | AGPL-3.0 (OSS) / Commercial | **Rejected for Partner/Marketplace Embedding** — AGPL disclosure risk; exchange analytics served natively via `/api/v1/marketplace/analytics`. |
| **Kong Insomnia** | `Kong/insomnia` | Apache-2.0 (with SBOM + Inso CLI) | **Adopted for API Testing & CI Collections** — permissive Apache-2.0 license; imports `/api/v1/openapi.json` directly for buyer & supplier API verification. |

## 2. Security Assessment Summary

- Supplier credentials (`tbsup_...`) and buyer keys (`tbe_...`) are SHA-256 hashed at rest; upstream carrier secrets are never exposed to buyers or frontend clients.
- Confidential supplier wholesale prices are stripped from all buyer/public catalog, quote, and order endpoints.
- All supplier URLs (`apiBaseUrl`, `webhookUrl`, `docsUrl`) pass SSRF validation (`assertSafeOutboundUrl`).
- Negative margins, below-MOQ quantities, unverified supplier publishing, and unverified country coverage are rejected server-side.

## 3. Global Compliance & Regulatory Gap Analysis (SA, AE, NL, BE, EU)

A wholesale software exchange does **not** automatically authorize every telecom, messaging, or money-transmission activity in every jurisdiction. Local legal review is required before production launch in each market:

- **Direct Telebey vs. Licensed Supplier Delivery:** Cross-border wholesale software brokering and travel eSIM resale through GSMA-certified licensed suppliers differs fundamentally from operating as a licensed local MVNO, allocating local phone numbers (MSISDNs), terminating A2P SMS/OTP traffic, or holding regulated customer settlement escrow funds.
- **Saudi Arabia (`SA`):** CST MVNO/reseller authorization & A2P SMS sender-ID registration, Saudi PDPL cross-border transfer compliance, ZATCA e-invoicing (`15%` VAT), SAMA payment/escrow rules.
- **UAE (`AE`):** TDRA telecom/A2P messaging approvals, UAE PDPL, FTA (`5%` VAT), CBUAE Stored Value / payment settlement licensing before holding third-party funds.
- **Netherlands (`NL`), Belgium (`BE`), EU (`EU`):** ACM / BIPT telecom notifications for local numbering/voice/SMS, GDPR Art. 44–49 cross-border transfers, EU PSD2 / commercial agent exemption review before acting as merchant-of-record for supplier payouts, and EU/OFAC/UN sanctions screening on all corporate suppliers and buyers prior to KYB approval.

## 4. Staged Rollout & Testing Checklist

1. Toggle `TELEBEY_MARKETPLACE_ENABLED=true` in Staging only after applying additive migration `003_wholesale_marketplace.sql`.
2. Execute all 16 automated test suites (`tests/next-level-13.test.mjs` through `tests/plans.test.mjs`) + Insomnia OpenAPI 3.1 contract checks.
3. Onboard pilot verified suppliers via Super Admin KYB, run sandbox bulk orders, verify double-entry trial balance, and promote to Production only after explicit sign-off.
