# Telebey Wholesale Telecom Exchange — Architecture, Reuse Map & Database Design

## 1. Existing Module Reuse Map (Zero Duplication)

| Exchange Requirement | Reused Telebey Module | Next Level 13 Extension |
|---|---|---|
| Provider Adapter Layer | `src/lib/server/providers/engine.ts` + `supplier/{firsty,miragetel,telnyx,zetexa,sudarva,http}.ts` | Multi-supplier onboarding, KYB verification, `tbsup_...` Supplier API keys, and verified country coverage validation (`exchangeCore.ts`). |
| Multi-Currency FX | `src/lib/server/finance/multiCurrency.ts` | Centralized wholesale quotation FX conversion (`EUR`/`SAR`/`AED`/`USD`/`GBP`). |
| Double-Entry Settlement | `src/lib/server/finance/doubleEntryLedger.ts` | Posts balanced buyer-clearing, supplier-payable, and Telebey-margin journals ONLY upon verified payment confirmation (`pricingRoutingSettlement.ts`). |
| Enterprise Buyer Auth | `src/lib/server/enterprise/tenantCore.ts` (`tbe_...`) | Enterprise white-label partners purchase wholesale directly with their existing scoped tenant keys. |
| Governance & AI Telemetry | `src/lib/server/superadmin/governance.ts`, `ai/modelRouter.ts`, `ai/observability.ts` | 9 Marketplace AI Intelligence agents with `dataSources`, `confidence`, and `APR-...` human approval gates (`marketplaceAiAgents.ts`). |

## 2. Wholesale Exchange Architecture Diagram

```mermaid
flowchart TD
    Sup["Verified Telecom Suppliers (MNO / MVNO / eSIM / Roaming / IoT / A2P SMS)"] -->|tbsup_... API| Cat["Unified 5-Category Catalog + Price History"]
    Buyer["Qualified B2B Buyers (Operators / Travel / White-Label / IoT)"] -->|tbe_... API or /marketplace UI| Quote["Wholesale Quotation & Smart Router (6 Policies)"]
    Cat --> Quote
    Quote --> Ord["Idempotent Bulk Orders (paymentStatus=pending)"]
    Ord -->|Verified Payment Confirmation| Settle["Immutable Double-Entry Ledger Settlement"]
    SuperAdmin["Telebey Super Admin"] --> KYB["Supplier KYB Approval & Global Exchange Analytics"]
    KYB --> Cat
    Cat --> AI["9-Agent Marketplace AI (Read-Only + APR-... Approval Gate)"]
    Ord --> AI
```

## 3. Additive Database & PostgreSQL 16 Migration (`003_wholesale_marketplace.sql`)

- Feature-flagged via `TELEBEY_MARKETPLACE_ENABLED` (toggleable without redeployment).
- Additive PostgreSQL 16 migration: `apps/telebey/infra/migrations/postgres/003_wholesale_marketplace.sql` creates `marketplace.suppliers`, `supplier_api_keys`, `products`, `price_history`, and `orders` with strict `CHECK` constraints (`wholesale_price_minor > 0`, `min_order_qty >= 1`, `payment_status IN ('pending','paid','failed','refunded')`) and zero destructive alterations to retail or enterprise tables.
