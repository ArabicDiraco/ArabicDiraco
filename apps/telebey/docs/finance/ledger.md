# Immutable Double-Entry Financial Ledger

Implemented in `src/lib/server/finance/doubleEntryLedger.ts` (`GET/POST /api/v1/finance/ledger`).

## Core Accounting Invariants
1. **Strict Balance Enforcement:** `postDoubleEntryJournal()` rejects any journal where `SUM(debit_minor) !== SUM(credit_minor)` or total `<= 0` with `400 UNBALANCED_JOURNAL`.
2. **Immutable Lines Only:** Balances are ALWAYS computed dynamically by aggregating `telebey_gl_lines`—never mutated via direct `UPDATE balance` statements. Corrections are recorded via explicit reversing journals or credit notes.
3. **Multi-Currency Trial Balance (`getTrialBalance()`):** Verifies `SUM(debits) === SUM(credits)` independently for every currency (`AED`, `SAR`, `EUR`, `USD`, `GBP`).

## Chart of Accounts Structure
- `ASSET:GATEWAY_CLEARING:<GATEWAY>` — Receivable from licensed payment processors
- `ASSET:AR:<COUNTERPARTY>` / `ASSET:AR_SUBSCRIPTION:<SUB_ID>` — Accounts receivable
- `LIABILITY:CUSTOMER_WALLET:<USER_ID>` — Closed-loop prepaid customer service balance
- `LIABILITY:VAT_PAYABLE:<COUNTRY>` — Collected regional VAT payable to tax authorities
- `REVENUE:TELECOM_SERVICES` / `REVENUE:TELECOM_USAGE` / `REVENUE:TELECOM_ROAMING` / `REVENUE:TELECOM_INVOICED`
- `EXPENSE:REFUNDS_AND_CREDITS`
