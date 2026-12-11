# Banking roadmap

| # | Milestone | Status |
|---|---|---|
| R1 | Banking core: customers, members, multi-currency accounts, sub-ledger, holds, idempotent transfers with state machine, FX, external payments (sandbox rail), cards (sandbox issuer), KYC/KYB/screening/monitoring cases, reversals with approval, reconciliation, notifications, API, tests, DB guards | **Done** (backend) |
| R1-UI | Customer web banking and ops/compliance UI in `apps/web` (English/Arabic, RTL, light/dark) | See `PROGRESS.md` |
| R2 | Strong customer authentication: MFA, step-up for payments and new beneficiaries, device binding (touches the protected auth repo → owner decision) | Waiting |
| R3 | Daily sub-ledger → general-ledger summary journal per currency; safeguarding reconciliation against partner statements | Next engineering task |
| R4 | Choose licensing route and partners; production adapters (KYC, screening, rails, cards, FX); signed webhooks | Waiting for founder |
| R5 | Scheduled jobs: quote/hold expiry, card-hold expiry, nightly reconciliation with alerts | Planned |
| R6 | Business banking extras: bulk payments, per-user limits, approval policies per amount band, accounting exports | Planned |
| R7 | Data protection: field encryption, retention, subject-access export, erasure workflow | Planned |
| R8 | Native mobile app | Planned (app-store publishing needs approval) |
| R9 | Europe: EMI/PI partner, SEPA, GDPR, DORA | Later |
