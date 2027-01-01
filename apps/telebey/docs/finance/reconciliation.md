# Automated Settlement & Reconciliation Engine

Implemented in `src/lib/server/finance/invoicingAndRecon.ts` (`GET /api/v1/finance/reconciliation`).

## Automated Checks
1. **Double-Entry Trial Balance Check:** Verifies `SUM(debits) === SUM(credits)` across every currency in `telebey_gl_lines`.
2. **Gateway Failure Audit:** Flags failed payment intents across all 8 adapters.
3. **Duplicate Capture Detection:** Detects duplicate captured payments for the same customer, currency, and amount within a 60-second window.
4. **Order Arithmetic Verification:** Cross-checks every `telebey_orders` total against the sum of its line items.

## Non-Negotiable Safety Rule
`autoAdjustmentDisabled: true` — The reconciliation engine **never** silently alters disputed financial records or posts unapproved balancing entries. All discrepancies are surfaced to `FINANCE_ADMIN` for human review and approved journal/credit-note resolution.
