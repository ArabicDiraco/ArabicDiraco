# Diraco Pay: architecture

Diraco Pay is a banking app for personal and business customers (accounts, card, crypto wallets, send, receive, exchange, getting paid with payment links and QR codes) and the place to pay DIRACO invoices. **Everything runs in a sandbox: no real money, card or crypto moves.** See [COMPLIANCE_REQUIREMENTS.md](COMPLIANCE_REQUIREMENTS.md) for what must exist before that changes.

```
 Browser (payer, business, staff)
   │  HTTPS, session cookie only (no tokens, no keys in the browser)
   ▼
 Pay site ─ SvelteKit (repository root, src/)
   │  server-side only: X-Diraco-Pay-Key service key, short-lived banking token per payer
   ▼
 DIRACO API ─ .NET 9 (backend/src)                    ┌──────────────────────────────┐
   ├─ Banking module: customers, accounts, cards,      │ PostgreSQL: DIRACO's database │
   │  transfers, FX, crypto, payment links, team       │ book of record                │
   ├─ BankLedger: double-entry, append-only, holds ────▶│ (ledger guarded by triggers)  │
   ├─ Compliance: KYC/KYB cases, screening, alerts     └──────────────────────────────┘
   ├─ Ops console API (permission engine, audit trail)
   │
   ├──HTTP──▶ Hyperswitch router (self-hosted) ─▶ test processor (sandbox)
   │          card payments, refunds; signed webhooks back to /api/v1/diraco-pay/webhooks/hyperswitch
   │
   └──HTTP──▶ Formance Ledger v2 (self-hosted) ── second double-entry ledger, copy of every transaction,
              compared with DIRACO's balances
```

## Parts

| Part | Where | What it owns |
|---|---|---|
| Pay site | `src/` (SvelteKit 2, adapter-node) | Pages, sign-in with auth.diraco.com (PKCE), the encrypted session cookie, server-side calls to the API. Never sees card data or banking secrets in the browser. |
| DIRACO API | `backend/src/ArabicDiraco.Api` | HTTP API, auth, rate limits, background workers. |
| Banking module | `backend/src/ArabicDiraco.Application/Banking` | All banking rules. `BankingService` (customers), `BankingOpsService` (operations), `BankTransferEngine` (transfer state machine), `BankLedger` (postings). |
| Database | PostgreSQL 16, migrations in `CmsMigrator` | The book of record. Postings are append-only; database guards check sequence, running balance, currency and zero sum at commit. |
| Payment switch | Hyperswitch, separate service | Card payment processing and refunds for payment links (when switched on). |
| Second ledger | Formance Ledger v2, separate service | Independent copy of every ledger transaction for finance and audit (when switched on). |
| Provider adapters | `BankingProviders.cs` | KYC, screening, FX, payment rails, card issuing. **Sandbox implementations only.** |

## How a card payment on a payment link works

1. The payer opens `/l/{code}`. The Pay site reads the link through the service key and shows the business's display name, never its account.
2. The payer confirms. The site sends `POST /api/v1/diraco-pay/links/{code}/pay` with an idempotency key.
3. The API locks the business account and checks the link (active, not expired, method allowed, amount).
4. With Hyperswitch on, the API creates and confirms the payment in Hyperswitch with a stable `payment_id`. Anything but `succeeded` stops here: nothing is booked.
5. The ledger posts settlement → business account (amount minus fee) and → fees, in one database transaction with the payment record, notification, audit entry and outbox event.
6. The receipt goes back to the payer. A retry with the same key returns the same receipt.
7. Later: Hyperswitch webhooks update the provider status, and the mirror worker copies the transaction to Formance.

## Design rules

- **One book of record.** DIRACO's PostgreSQL ledger decides whether money may move (balances, holds, limits, second approval). Outside services are either processors (Hyperswitch) or copies (Formance). A webhook never creates money.
- **Idempotent everywhere money moves.** Every payment, transfer and refund has a key, and the provider ids are derived from it.
- **Sandbox is enforced, not just labelled.** The API refuses to start with `Banking:Mode` other than `sandbox`, and refuses a Hyperswitch key that isn't a sandbox key while banking is a sandbox.
- **Integrations are modular and optional.** Each is off by default and switched on with configuration. Without them, link card payments are simulated inside DIRACO and nothing is copied.
- **Self-hosted.** Hyperswitch and Formance run on DIRACO's own infrastructure next to the API, on a private network.

More detail: [`backend/docs/banking/ARCHITECTURE.md`](backend/docs/banking/ARCHITECTURE.md) (banking module), [`backend/docs/architecture.md`](backend/docs/architecture.md) (platform), [`docs/integrations/OSS_EVALUATION.md`](docs/integrations/OSS_EVALUATION.md) (why these components).
