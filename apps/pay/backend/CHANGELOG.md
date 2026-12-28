# Changelog

## Unreleased — cards with an own design (28 Dec 2026, sandbox)

### Added
- A card keeps the look its holder made with the card maker (`design` when ordering, `PUT …/cards/{id}/design` for a
  virtual card). Only the text of a design is accepted: pattern, colours, finish, background and sticker, never a name.
- Migration `20261228_01_banking_card_design`; tests: 1 unit, 1 integration.

## Unreleased — Diraco Pay integrations (12 Dec 2026, sandbox)

### Added
- Self-hosted **Hyperswitch** for card payments on payment links (`Banking:Hyperswitch`): a payment is booked only when
  Hyperswitch reports it succeeded; stable payment and refund ids, so retries never charge twice; sandbox keys only.
- Full refunds of card sales (`POST /api/v1/banking/customers/{c}/sales/payments/{id}/refund`), owners, admins and
  approvers; ledger reversal plus Hyperswitch refund. Refunded sales leave the sales totals.
- Signed Hyperswitch webhooks (`POST /api/v1/diraco-pay/webhooks/hyperswitch`, HMAC-SHA512), kept once per event;
  `GET /api/v1/banking/ops/provider-events`.
- Self-hosted **Formance Ledger v2** as a second ledger (`Banking:Formance`): every transaction copied with its
  reference, retried with back-off, balances compared at `GET /api/v1/banking/ops/ledger/mirror`.
- Migration `20261212_01_banking_integrations`; tests: 7 unit, 4 integration (stand-ins with the services' API
  behaviour), plus a run against the real services.

## Unreleased — banking (sandbox)

### Added
- Banking module (`src/ArabicDiraco.Application/Banking`): personal and business customers with members and roles;
  multi-currency accounts (AED, EUR, USD, GBP); a double-entry customer sub-ledger with running balances, holds and
  compensating transactions; idempotent internal, FX and external transfers with a state machine; business dual
  approval; FX quotes with spread and expiry; beneficiaries with IBAN/BIC checks and screening; cards (sandbox issuer,
  tokens only) with freeze, limits and simulated authorisation and capture; KYC/KYB, screening, monitoring and
  suspicious-activity cases decided by people; reversals through the approval engine; reconciliation; in-app
  notifications; statements with CSV.
- Provider interfaces with sandbox implementations for KYC/KYB, screening, FX, payment rails and card issuing.
- Migration `20261211_11_banking_core` with PostgreSQL guards (append-only postings and transactions; running balance,
  sequence, currency, non-negative and zero-sum checks at commit).
- API `/api/v1/banking` and `/api/v1/banking/ops`; eight `banking.*` events in the catalogue.
- Tests: 12 unit tests, 13 integration tests (two PostgreSQL-only: concurrency and guards).
- Docs: `docs/banking/*`, `AUDIT.md`, `PROGRESS.md`, `THIRD_PARTY_LICENSES.md`, `APPROVAL_REQUIRED.md`,
  `KNOWN_LIMITATIONS.md`.

- `apps/banking`: customer web banking (SvelteKit, sandbox) under `/c/{reference}`; tokens only in httpOnly cookies,
  all API calls server-side; English/Arabic (RTL), light/dark.
- Admin: banking operations and compliance console under `/banking` (overview, customers, compliance cases, transfers
  with rail outcome and reversal requests, ledger with sandbox funding and reconciliation), shown in a Banking sidebar
  group by `banking.*` permissions (D10); SDK `client.bankingOps`.
- End-to-end script `apps/banking/scripts/e2e.mjs` (36 checks over web banking and the admin) and screenshots in
  `docs/screenshots/banking`.

### Changed
- `IApplicationDbContext` gains `DiscardChanges`, `InTransactionAsync`, `LockBankAccountsAsync` and `IsWriteConflict`.
- The DbContext refuses updates and deletes of banking transactions, postings and transfer events.
