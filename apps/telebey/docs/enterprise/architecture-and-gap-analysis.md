# Telebey Multi-Tenant Enterprise Architecture & Gap Analysis

## 1. Existing System Discovery & Reuse Matrix

Rather than rebuilding Telebey, Next Level 12 directly reuses and extends proven modules already operating inside `apps/telebey`:

| Capability | Existing Module Reused | Next Level 12 Extension Added |
|---|---|---|
| Partner Orgs & 4-Tier Hierarchy | `src/lib/server/b2b/resellerHierarchy.ts` | Linked via `tenant.orgId`, enforcing `maxResellerDepth <= 3` and Super Admin tenant status governance (`pending_approval`, `active`, `suspended`). |
| Domain & Storefront Config | `src/lib/server/b2b/whiteLabel.ts` | Extended with multi-domain/subdomain roles (`primary_web`, `customer_portal`, `esim_portal`, `support_portal`), DNS TXT verification, ACME TLS status, typography, legal pages, and mobile app build metadata (`tenantCore.ts`). |
| Double-Entry Financial Ledger | `src/lib/server/finance/doubleEntryLedger.ts` | Every white-label sale posts balanced debits/credits across Partner Receivable, Wholesale Revenue, Platform Fee Revenue, Reseller Commission Payable, and Partner Net Margin (`whiteLabelCatalogAndBilling.ts`). |
| Governance & Audit Chain | `src/lib/server/superadmin/governance.ts` | Tenant lifecycle changes append to the global SHA-256 chain AND per-tenant `telebey_tenant_audit_logs`. |
| AI Router & Observability | `src/lib/server/ai/modelRouter.ts`, `observability.ts` | Added 9 tenant-isolated Enterprise AI Agents (`enterpriseAiAgents.ts`) with full trace logging. |

## 2. Multi-Tenant Architecture Diagram

```mermaid
flowchart TD
    Edge["Custom Partner Domains (brand.com / app. / esim. / support.)"] --> Resolve["Domain Resolver + TLS Termination"]
    PartnerAPI["Partner & Reseller API Clients (Bearer tbe_...)"] --> AuthMW["Tenant Auth & Isolation Middleware (routeAuth.ts)"]
    SuperAdmin["Telebey Central Super Admin"] --> Gov["Tenant Governance & Wholesale Control"]
    Resolve --> Core["Shared Telebey SvelteKit / Node Core"]
    AuthMW --> Core
    Gov --> Core
    Core --> DB["SQLite Dev / PostgreSQL 16 + Row-Level Security (002_enterprise_whitelabel_rls.sql)"]
    Core --> Ledger["Double-Entry Financial Ledger"]
    Core --> Providers["Abstracted Telecom Providers (Firsty / MirageTEL / Telnyx / Zetexa / Sudarva)"]
    Core --> AI["9 Tenant-Scoped Enterprise AI Agents"]
```

## 3. Database Changes & Non-Destructive PostgreSQL 16 Migration

- Local runtime tables auto-initialize additively without altering any existing Telebey customer or order tables.
- Production PostgreSQL 16 migration script: `apps/telebey/infra/migrations/postgres/002_enterprise_whitelabel_rls.sql`
  - Creates the `enterprise` schema (`tenants`, `whitelabel_brands`, `brand_domains`, `tenant_products`, `tenant_customers`, `tenant_api_credentials`, `tenant_sales`, `tenant_audit_logs`).
  - Enables **PostgreSQL Row-Level Security (RLS)** on every tenant-owned table so database queries enforce `tenant_id = current_setting('app.current_tenant_id', true)` as defense-in-depth beneath application middleware.
