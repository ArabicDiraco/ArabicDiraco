# Multi-Currency Financial Engine

Implemented in `src/lib/server/finance/multiCurrency.ts` and exposed via `GET /api/v1/finance/invoices?convert=<minor>&from=<ccy>&to=<ccy>`.

## Supported Currencies & Immutability Rules
- Supported today: **AED**, **SAR**, **EUR**, **USD**, **GBP** (all stored strictly in integer minor units — never floating-point currency math!).
- Every FX conversion returns `originalAmountMinor`, `originalCurrency`, `convertedAmountMinor`, `targetCurrency`, `exchangeRate`, and `rateTimestamp`.
- **Immutability Rule:** Once a payment intent, ledger journal, or invoice is recorded, its original currency and minor amount are never silently mutated.
