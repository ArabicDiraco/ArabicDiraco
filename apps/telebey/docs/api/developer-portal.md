# Telebey Partner Developer Portal & TM Forum Open APIs

Served dynamically at `GET /api/v1/developer/portal` and documented in OpenAPI 3.1 at `GET /api/v1/openapi.json`.

## Partner API Surfaces

### 1. Native Telebey Partner REST API
- `GET /api/v1/partner/catalog?market=SA` — Reseller-tier pricing, coverage & operators
- `GET/POST /api/v1/partner/orders` — Idempotent (`Idempotency-Key`) eSIM ordering & billing history
- `GET/POST /api/v1/partner/subscriptions` — Provisioned inventory, usage & lifecycle transitions
- `GET/POST /api/v1/partner/webhooks` — HTTPS-only SSRF-validated webhook config & monthly quota

### 2. TM Forum Open API Standards (Apache-2.0 Compatibility)
- **TMF620 Product Catalog Management v4:** `GET /api/v1/tmf/productCatalogManagement/v4/productOffering`
- **TMF622 Product Ordering Management v4:** `GET/POST /api/v1/tmf/productOrderingManagement/v4/productOrder`
- **TMF637 Product Inventory Management v4:** `GET /api/v1/tmf/productInventory/v4/product`

## Sandbox, Telemetry & SDKs
- Sandbox credentials use prefix `tbp_test_` and provision deterministic test ICCIDs without touching real carriers or live balances.
- Authenticated partners calling `GET /api/v1/developer/portal` receive their live quota consumption, recent API request logs (`telebey_partner_request_logs`), and webhook delivery logs (`telebey_partner_webhook_logs`), alongside copy-ready cURL, TypeScript, and Python SDK snippets.
