# Supplier Integration, 5-Category Product Model, Pricing Engine & API Specs

## 1. Supplier Onboarding & Verification Gate

- Supports 11 supplier categories: `mno`, `mvno`, `esim_provider`, `roaming_provider`, `aggregator`, `sms_provider`, `voice_provider`, `data_provider`, `iot_provider`, `satellite_provider`, `enterprise_provider`.
- Every supplier registers into `pending_verification` with business docs, regulatory license references, verified country list, and SSRF-validated API/webhook/docs URLs.
- **Zero Auto-Activation:** Unverified suppliers cannot receive `tbsup_...` API credentials or publish live offers (`403 SUPPLIER_NOT_VERIFIED`).
- **Coverage Honesty:** Publishing an offer for a country outside the supplier's verified `supportedCountries` is rejected (`400 UNVERIFIED_SUPPLIER_COVERAGE`).

## 2. Unified 5-Category Product Catalogue

1. `esim` (Regional, Global, Country, Data-Only, Voice-Enabled)
2. `mobile_connectivity` (Physical SIM, Mobile Data, Voice, SMS, Prepaid, Postpaid)
3. `roaming` (International, Regional, Global, Country)
4. `enterprise_iot` (IoT Connectivity, Private Network, Enterprise Data, Dedicated)
5. `messaging` (SMS, International SMS, A2P Messaging, OTP Delivery)

Every price edit increments `priceVersion` and appends an immutable entry to `telebey_mkt_price_history`.

## 3. Wholesale Pricing & Quotation Engine

- Supports 7 commercial models: `wholesale`, `pay_as_you_go`, `prepaid`, `monthly_commitment`, `volume_tiered`, `enterprise_contract`, `custom_negotiated`.
- Volume tiers (`>=100` units: 5% discount; `>=500` units: 10% discount), MOQ validation (`400 BELOW_MOQ`), multi-currency conversion, and strict **Negative Margin Guard** (`400 NEGATIVE_MARGIN_BLOCKED` unless explicitly authorized by Super Admin).
- Confidential supplier wholesale prices (`supplierWholesalePriceMinor`) are stripped from buyer and public API responses; buyers see only Telebey's buyer offer price.

## 4. Buyer & Supplier OpenAPI 3.1 Endpoints (`/api/v1/marketplace/*`)

- `GET/POST /api/v1/marketplace/suppliers` — Supplier registration, Super Admin KYB review, and `tbsup_...` key issuance
- `GET/POST /api/v1/marketplace/products` — Buyer catalog search, Supplier publish/price-versioning, and price history audit
- `POST /api/v1/marketplace/quotes` — Volume/FX quotation calculator
- `POST /api/v1/marketplace/routing` — Smart Provider Routing across 6 policies
- `GET/POST /api/v1/marketplace/orders` — Idempotent bulk ordering (`pending`) & verified settlement confirmation
- `GET /api/v1/marketplace/analytics` — Scoped Super Admin, Buyer, and Supplier analytics
- `GET/POST /api/v1/marketplace/ai` — 9 Marketplace AI Intelligence agents
