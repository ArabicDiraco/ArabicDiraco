# Telebey API Marketplace & Commercial Models

Implemented in `src/lib/server/developers/apiMarketplace.ts` (`GET/POST /api/v1/developers/marketplace`).

## Transparent Commercial Models
- `free_developer` — Sandbox + low-volume catalog/testing access
- `pay_as_you_go` — Per-call or per-provisioned-eSIM metered usage
- `monthly_pro` — Predictable monthly API subscription with higher rate limits
- `usage_based` — Connected to Telebey's double-entry ledger & sequential invoicing
- `enterprise_agreement` — Custom SLA & white-label distribution (`pending_sales_approval`)

**Zero Surprise Billing Rule:** Subscribing to any paid commercial model without `explicitAgreementAccepted: true` is rejected with `400 COMMERCIAL_AGREEMENT_REQUIRED`.
