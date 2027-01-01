# Telebey Customer Prepaid Service Wallet

Implemented in `src/lib/server/finance/customerWallet.ts` (`GET/POST /api/v1/finance/wallet`).

## Architecture & Safeguards
- Every wallet balance is derived strictly from `doubleEntryLedger.ts` account `LIABILITY:CUSTOMER_WALLET:<userId>` scoped per currency (`SAR`, `AED`, `EUR`, `USD`, `GBP`).
- Supports authorized `fund`, `deduct` (with strict non-negative balance check), `refund_credit`, and chronological wallet statements.
- **Mandatory Regulatory Guardrail:** Every wallet response explicitly declares:
  - `classification: "closed_loop_prepaid_telecom_balance"`
  - `isRegulatedBankDeposit: false`
  - `storedValueRegulatoryReviewRequired: true`
- Never market or operate this balance as a regulated bank deposit or open-loop e-money wallet without national central bank / financial regulator licensing (SAMA, CBUAE, DNB, NBB).
