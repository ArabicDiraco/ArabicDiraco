# Telebey Organized API Catalogue

Live machine-readable OpenAPI 3.1 specification: `GET /api/v1/openapi.json` (78 documented paths).

## Five External API Categories (`GET /api/v1/developers/marketplace`)
1. **CUSTOMER:** `/api/v1/users`, `/api/v1/accounts`, `/api/v1/devices` (`customers:read`)
2. **PRODUCT:** `/api/v1/packages`, `/api/v1/markets`, `/api/v1/pricing`, `/api/v1/tmf/productCatalogManagement/v4/productOffering` (`products:read`, `pricing:read`)
3. **TELECOM:** `/api/v1/esim`, `/api/v1/sim`, `/api/v1/subscriptions`, `/api/v1/usage`, `/api/v1/tmf/serviceOrdering/v4/serviceOrder` (`telecom:read`, `telecom:provision`, `subscriptions:read`, `usage:read`)
4. **FINANCIAL:** `/api/v1/finance/payments`, `/api/v1/finance/invoices`, `/api/v1/billing` (`financial:read`)
5. **PARTNER:** `/api/v1/partner/catalog`, `/api/v1/partner/orders`, `/api/v1/partner/subscriptions`, `/api/v1/tmf/productOrderingManagement/v4/productOrder` (`partner:read`, `partner:write`)

All APIs return standardized envelopes (`{ ok, data, meta: { requestId, version, timestamp } }`), enforce `Idempotency-Key` on financial/order writes, and never expose internal administration endpoints.
