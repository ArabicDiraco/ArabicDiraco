# Reseller Financial Engine & Commercial Models

Built on top of `src/lib/server/b2b/resellerHierarchy.ts`, `src/lib/server/global/pricingEngine.ts`, and `src/lib/server/finance/invoicingAndRecon.ts`.

## Supported Reseller Commercial Models
1. **Prepaid Balance:** Funded via authorized wire/gateway top-up (`credit_topup`); orders debit against available balance.
2. **Postpaid Invoicing:** Sequential `reseller_invoice` (`INV-YYYY-XXXXXX`) with VAT & FX timestamp posted to `ASSET:AR:<orgId>`.
3. **Approved Credit Limits:** Enforced atomically in `recordB2bLedgerEntry()` (`balance >= -credit_limit_minor`). Credit limits require explicit human Finance approval (`creditApprovalBlocked: true` for AI).
4. **Multi-Level Commissions:** 4-tier hierarchy commission preview (`calculateHierarchyCommissions`) walking Reseller → Regional Distributor → Master Distributor.
5. **Wholesale Plus Markup:** Centralized reseller tiers (`bronze` 10%, `silver` 18%, `gold` 25%) plus tenant `customMarkupPct`.
