# Multi-Level Reseller Management System

Implemented in `src/lib/server/b2b/resellerHierarchy.ts` and exposed via `/api/v1/b2b/orgs` and `/api/v1/b2b/resellers`.

## Four-Tier Reseller Hierarchy

```mermaid
flowchart TD
    TB["Telebey Global Core"] --> MD["Level 1: Master Distributor"]
    MD --> RD["Level 2: Regional Distributor"]
    RD --> RS["Level 3: Reseller"]
    RS --> BC["Level 4: Business Customer / End Customer"]
```

## Hierarchy & Financial Controls

1. **Acyclic Rank Enforcement:** `registerB2bOrg()` validates `LEVEL_RANK[parent.level] < LEVEL_RANK[child.level]`, preventing circular hierarchies or privilege inversions (e.g., a `reseller` can never be parent of a `master_distributor`).
2. **Multi-Level Commission Calculation (`POST /api/v1/b2b/resellers` `action: "commission_preview"`):**
   - Walks cleanly from leaf reseller up through regional & master distributors, computing each tier's commission and Telebey's net retained revenue without double-counting.
3. **Auditable Financial Ledger (`telebey_b2b_ledger`):**
   - Every `credit_topup`, `order_debit`, `commission_earned`, and `refund_credit` writes an immutable ledger row and atomically updates `balance_minor`.
   - Debits enforce `balance_minor - amount >= -credit_limit_minor` to block unauthorized overdrafts.
   - Zero duplication of existing customer SIM/subscription tables (`telebey_sims` & `telebey_partner_orders` remain the single source of truth).
