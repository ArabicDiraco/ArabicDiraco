# Banking API (v1, sandbox)

All endpoints need a signed-in user (Bearer token) and are rate-limited (`cms` policy). Errors use the platform shape
`{ success: false, error: { code, message, details } }`. Amounts are decimal strings in the currency's decimals
(`"1250.50"`); responses also give whole minor units where useful.

## Customer banking — `/api/v1/banking`

Access is by membership: you see only customers you're an active member of; others return 404.

| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/sandbox` | any | sandbox notice |
| GET | `/customers` | any | your memberships |
| POST | `/customers` | any | register personal (`dateOfBirth`, 18+, one per user) or business (`registrationNumber`); opens the first account; starts KYC/KYB and screening |
| GET/PATCH | `/customers/{ref}` | read: any member; change: owner/admin | business `dualApprovalThreshold` |
| GET | `/customers/{ref}/overview` | member | accounts with balances, totals per currency, recent activity, pending approvals, unread notifications |
| GET/POST | `/customers/{ref}/accounts` | open: owner/admin | currencies AED, EUR, USD, GBP |
| GET | `/customers/{ref}/activity?accountId&from&to&page&pageSize` | member | postings, newest first |
| GET | `/customers/{ref}/accounts/{id}/statement?from&to&format=csv` | member | opening/closing balance, totals; CSV is formula-safe |
| GET/POST/PATCH/DELETE | `/customers/{ref}/members[/{id}]` | owner/admin | only owners manage owners; at least one owner stays |
| GET/POST/DELETE | `/customers/{ref}/beneficiaries[/{id}]` | owner/admin/initiator | internal (account number) or external (IBAN, BIC); screened |
| POST | `/customers/{ref}/quotes` | initiator+ | FX quote with spread and expiry |
| GET/POST | `/customers/{ref}/transfers` | create: initiator+ | `type` internal/fx/external; **idempotency key required** (`idempotencyKey` or `Idempotency-Key` header) |
| GET | `/customers/{ref}/transfers/{id}` | member | with state history |
| POST | `/customers/{ref}/transfers/{id}/approve` · `/reject` | approver/admin/owner, not the initiator | |
| POST | `/customers/{ref}/transfers/{id}/cancel` | initiator or admin | while waiting for approval |
| GET/POST | `/customers/{ref}/cards` | order: owner/admin | virtual (active at once) or physical (activate on delivery); `design` (optional) is the look made with the card maker |
| PUT | `/customers/{ref}/cards/{id}/design` | holder or owner/admin | another look for a virtual card; empty: the standard card; `CARD_PRINTED` for a physical one |
| POST | `/customers/{ref}/cards/{id}/freeze` · `unfreeze` · `activate` · `cancel` | holder or owner/admin | |
| PATCH | `/customers/{ref}/cards/{id}` | holder or owner/admin | daily/monthly limits, online, contactless |
| POST | `/customers/{ref}/cards/{id}/simulate-payment` | holder or owner/admin | sandbox: authorisation and hold; idempotent |
| GET | `/customers/{ref}/notifications` · POST `/notifications/read` | member | |

Error codes worth handling: `CUSTOMER_NOT_ACTIVE`, `INSUFFICIENT_FUNDS`, `ACCOUNT_FROZEN`, `ACCOUNT_CLOSED`,
`IDEMPOTENCY_KEY_REUSED`, `TRANSFER_STATE`, `CARD_STATE`, `CARD_PRINTED`, `LAST_OWNER`, `VALIDATION_ERROR`.

## Operations — `/api/v1/banking/ops`

| Method | Path | Permission |
|---|---|---|
| GET | `/summary` | `banking.customers` read |
| GET | `/customers?search&status` · `/customers/{ref}` | `banking.customers` read (views are audited) |
| POST | `/customers/{ref}/status` | `banking.customers` manage (reason required; can't lower risk below the rules) |
| POST | `/customers/{ref}/rescreen` | `banking.compliance` update |
| POST | `/accounts/{id}/status` | `banking.customers` manage (freeze/unfreeze, reason required) |
| GET | `/cases?status=active&type` · `/cases/{id}` | `banking.compliance` read |
| PATCH | `/cases/{id}` | `banking.compliance` update (in_review, escalated, assign) |
| POST | `/cases/{id}/decide` | `banking.compliance` publish (note required; not a member of the customer; person only) |
| GET | `/transfers?status` · `/transfers/{id}` | `banking.payments` read |
| POST | `/transfers/{id}/rail-outcome` | `banking.payments` update (sandbox stand-in for the rail's webhook) |
| POST | `/card-holds/{id}/capture` · `/release` | `banking.cards` update (sandbox clearing) |
| POST | `/sandbox/fund` | `banking.ledger` manage, sandbox only, idempotent |
| GET | `/ledger/system-accounts` · `/ledger/postings?account` | `banking.ledger` read |
| POST | `/ledger/reconcile` | `banking.ledger` read |

Reversal: `POST /api/v1/cms/approvals` with `operation: "banking.reverse"`, `input: { transaction, reason }`.
A different person approves it; only then the compensating transaction posts. Card and external payments can't be
reversed here (they come back through the provider as refunds or returns).
