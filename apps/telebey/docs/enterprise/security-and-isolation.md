# Enterprise Tenant Security Model & API Specifications

## 1. Server-Side Tenant Isolation (Zero Frontend-Only Filtering)

Every request to `/api/v1/enterprise/*` passes through `resolveEnterpriseCaller()` (`src/lib/server/enterprise/routeAuth.ts`):
- **Scoped Tenant API Keys (`tbe_sbx_...`, `tbe_live_...`):** Stored strictly as SHA-256 hashes (`key_hash`); plaintext is returned once at issuance and never persisted or re-exposed.
- **Immutable Tenant Binding:** A credential issued for `Tenant A` attempting to read or mutate `Tenant B` (via `?tenantId=`, body `tenantId`, domain ID, customer ID, or product ID) is rejected immediately with HTTP `403 CROSS_TENANT_ACCESS_BLOCKED`.
- **Production Approval Gate:** `environment: 'production'` keys cannot be issued while a tenant is `pending_approval` or `suspended` (`403 TENANT_NOT_APPROVED` / `TENANT_SUSPENDED`).
- **Wholesale Provider Protection:** Partners see only logical assigned provider IDs (e.g., `firsty`) and their wholesale cost tier — never Telebey's upstream carrier API secrets or raw carrier commercial agreements.
- **Zero Public Leakage:** Public storefront resolution (`GET /api/v1/enterprise/brands?domain=...`) returns branding and legal links only — never `tenantId`, `orgId`, wholesale costs, or credentials.

## 2. Enterprise API Endpoints (`/api/v1/enterprise/*`, OpenAPI 3.1)

| Endpoint | Methods | Purpose |
|---|---|---|
| `/api/v1/enterprise/tenants` | `GET`, `POST` | Super Admin tenant creation, approval/suspension, fee & provider assignment, and scoped API key issuance |
| `/api/v1/enterprise/brands` | `GET`, `POST` | Public verified storefront lookup (`?domain=`), brand config, custom domain registration, and DNS TXT verification |
| `/api/v1/enterprise/products` | `GET`, `POST` | White-label product catalog with automatic wholesale floor guard (`BELOW_WHOLESALE_PRICE`) and margin calculation |
| `/api/v1/enterprise/resellers` | `GET`, `POST` | Hierarchical reseller onboarding and listing under the enterprise partner |
| `/api/v1/enterprise/customers` | `GET`, `POST` | Tenant-isolated customer registry and auditable double-entry sale + commission recording |
| `/api/v1/enterprise/dashboard` | `GET` | 16-section Enterprise Partner Dashboard snapshot strictly isolated to one tenant |
| `/api/v1/enterprise/ai` | `GET`, `POST` | 9 tenant-isolated Enterprise AI Agents with anti-escalation and human approval gates |
