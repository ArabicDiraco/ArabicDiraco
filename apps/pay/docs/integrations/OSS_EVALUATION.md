# Open-source payment and ledger projects: evaluation for Diraco Pay

Status on 12 December 2026. Each project was cloned at the version below, and its licence file, architecture and dependencies were read from the source. Hyperswitch and Formance were also built or run locally. Only the projects marked **integrated** are used, and they run as **separate self-hosted services** reached over HTTP. Their code is not copied into, linked into or vendored into Diraco Pay. DIRACO's own code stays fully DIRACO's.

| Project | Version inspected | Licence (from the licence file) | Language and what it needs to run | Decision |
|---|---|---|---|---|
| [juspay/hyperswitch](https://github.com/juspay/hyperswitch) | tag `2026.12.11.0` | Apache-2.0. NOTICE: "Copyright 2022-2023 Juspay Technologies Private Limited" | Rust. PostgreSQL, Redis, and Superposition (Juspay's config service, which the router requires at start). Optional: Kafka, ClickHouse, a control centre and a hosted card form (SDK) | **Integrated**, for card payments on payment links, refunds and signed webhooks |
| [formancehq/ledger](https://github.com/formancehq/ledger) | `main` (v3, release candidate) and tag `v2.4.19` | MIT, "Copyright (c) 2021-present Formance Solutions" | Go, PostgreSQL. v3 adds Raft clustering | **Integrated: v2.4.19** (the stable line), as a second double-entry ledger that mirrors DIRACO's |
| [mojaloop/mojaloop](https://github.com/mojaloop/mojaloop) | `main` (documentation and governance repository) | Apache-2.0, Mojaloop Foundation | Points to many services. A full hub is roughly 20 services on Kubernetes | **Evaluated, not installed**: future payment-network layer |
| [mojaloop/central-ledger](https://github.com/mojaloop/central-ledger) | `main` (sbom v20.6.3) | Apache-2.0 | Node.js. MySQL 8, Kafka, Redis cluster, MongoDB (event log) | **Evaluated, not installed** |
| [mojaloop/account-lookup-service](https://github.com/mojaloop/account-lookup-service) | `main` (sbom v17.16.11) | Apache-2.0 | Node.js, MySQL, Redis | **Evaluated, not installed** |
| [mojaloop/ml-api-adapter](https://github.com/mojaloop/ml-api-adapter) | `main` (sbom v16.15.0) | Apache-2.0 | Node.js, Kafka | **Evaluated, not installed** |
| [tigerbeetle/tigerbeetle](https://github.com/tigerbeetle/tigerbeetle) | `main` | Apache-2.0 | Zig, a single static binary. Official clients include .NET, Go, Java, Node and Python | **Evaluated, not installed**: candidate engine when volume needs it |
| [apache/fineract](https://github.com/apache/fineract) | `develop` | Apache-2.0 (ASF) | Java (toolchain 25), Spring. MariaDB, MySQL or PostgreSQL. Optional: ActiveMQ or Kafka | **Evaluated, not installed**: candidate for loans and savings products |
| [killbill/killbill](https://github.com/killbill/killbill) | `master` (0.25.8-SNAPSHOT) | Apache-2.0 | Java, MySQL or PostgreSQL | **Evaluated, not installed**: candidate for subscription billing |

## Integrated

### Hyperswitch: payment orchestration (priority 1)

- **What it does in Diraco Pay:** when `Banking:Hyperswitch:Enabled` is true, a card payment on a payment link is created and confirmed in Hyperswitch (`POST /payments`). DIRACO books it in its own ledger **only when Hyperswitch reports `succeeded`**. A declined or unfinished payment books nothing, and the link stays payable.
- **No double charges:** the Hyperswitch `payment_id` is derived from the link and the Pay site's idempotency key (`dp_` + 32 hex characters). A retry, or a second attempt after a database conflict, finds the same payment instead of charging again. Refunds use a stable `refund_id` (`dr_…`) the same way.
- **Refunds:** `POST /refunds`, in full. The ledger reverses the original lines; the refund is refused when the business no longer holds the money.
- **Webhooks:** `POST /api/v1/diraco-pay/webhooks/hyperswitch`.
  - Signature: `X-Webhook-Signature-512` header, hex HMAC-SHA512 of the raw body with the profile's `payment_response_hash_key`. Checked in constant time, exactly as Hyperswitch signs (`crates/router/src/core/webhooks/types.rs`).
  - Each event is kept once per `event_id`. A webhook updates the provider status of a sale DIRACO knows. A webhook never moves money: an unknown payment is kept as `unmatched` for operations.
- **Sandbox only:**
  - While `Banking:Mode` is `sandbox`, the API refuses to start unless the key starts with `snd_` or `dev_`.
  - The payer never types card details into DIRACO. In the sandbox the server sends Hyperswitch's documented test card to a test processor.
  - Going live needs Hyperswitch's hosted card form (its SDK), so card data never reaches DIRACO's servers (PCI DSS scope), plus a real processor contract. See [ROADMAP.md](../../ROADMAP.md).
- **Code:**
  - `backend/src/ArabicDiraco.Application/Banking/Hyperswitch.cs`: options, signature checks, ids.
  - `BankingService.Integrations.cs`: refunds and webhooks.
  - `BankingService.PaymentLinks.cs`: the payment flow.
  - `backend/src/ArabicDiraco.Infrastructure/Banking/IntegrationClients.cs`: the HTTP client.
- **Checked against the real service:** router `2026.12.11.0` (Docker Hub image `juspaydotin/hyperswitch-router:2026.12.11.0-standalone`, run natively), PostgreSQL 16, Redis 7 and the built-in `pretendpay` test processor:
  - a 125.50 AED payment came back `succeeded`, and a retry made no second payment;
  - the full refund came back `succeeded`;
  - a signed webhook was accepted, and a wrong signature was refused.
- **Note:** the router needs Superposition at start. For the local test, a small stand-in served the defaults from Hyperswitch's own `config/superposition_seed.toml`. A real deployment runs Superposition itself (see [DEPLOYMENT.md](../../DEPLOYMENT.md)).

### Formance Ledger: financial accounting (second ledger)

- **What it does:** when `Banking:Formance:Enabled` is true, a background worker copies every DIRACO ledger transaction to Formance:
  - `POST /v2/{ledger}/transactions?force=true`, with DIRACO's `TX-…` reference (Formance refuses a duplicate reference, so a transaction is never copied twice);
  - DIRACO's id and kind are added as metadata.
- **Account mapping:**
  - Customer accounts become `diraco:accounts:{number}`.
  - System accounts become `diraco:system:{key}:{currency}`.
  - Assets use Formance notation with DIRACO's minor units: `AED/2`, `USDC/6`, `BTC/8`, `ETH/9`.
- **Why a mirror and not the book of record:** DIRACO's ledger already checks balances, holds, limits and the second approval inside the same database transaction as the payment itself, with database guards (append-only postings, zero-sum per currency). Moving that check to a separate service over HTTP would split one atomic step into two. Formance gives an independent second ledger for finance and audit, queryable with its own API, and the two are compared.
- **Comparison:** `GET /api/v1/banking/ops/ledger/mirror` (operations staff with ledger read access) shows:
  - how many transactions were copied, have failed or are waiting;
  - whether every account's balance in Formance equals DIRACO's, per asset, over everything copied.
  - When Formance is down, copies wait and are retried with growing pauses (30 s up to 1 h); DIRACO keeps working.
- **Code:** `backend/src/ArabicDiraco.Application/Banking/LedgerMirror.cs`, `backend/src/ArabicDiraco.Api/BackgroundServices/LedgerMirrorWorker.cs`, and the client in `IntegrationClients.cs`.
- **Checked against the real service:** Formance `v2.4.19`, built from source (Go), on PostgreSQL 16. All 33 existing transactions of the test database were copied, the 22 accounts compared equal, and the new payment and refund were copied within seconds.
- **Why v2 and not v3:** v3 is a release candidate with a new Raft storage layer. Re-check v3 when it reaches a stable release.

## Evaluated, not installed

The rule "do not blindly install unnecessary repositories" applies here: each of these was read at the source level, and none of them is needed for what Diraco Pay does today.

### Mojaloop: future payment network infrastructure

- **What it is:** an open-source *hub* for an inclusive instant-payment scheme between many financial institutions. It provides:
  - account lookup: which institution holds this phone number or ID (account-lookup-service);
  - quotes;
  - transfers with a two-phase prepare/fulfil commit, using the FSPIOP and ISO 20022 APIs (ml-api-adapter in front, central-ledger for positions and settlement windows).
- **Fit:** Mojaloop is what a *scheme operator* runs, or what a participant connects to. Diraco Pay is not a scheme operator, and no Mojaloop-based scheme connection is authorised. In the UAE the domestic instant payment platform is operated under the Central Bank (Aani/IPP); access goes through a licensed participant, not by running a hub.
- **Cost if installed:**
  - about 20 services, Kafka, MySQL, Redis cluster, MongoDB and Kubernetes (Helm);
  - a large operational load for no live counterparty.
- **Decision:** don't install. If DIRACO later joins a Mojaloop-based scheme, it would connect as a DFSP (participant) through the FSPIOP API behind the existing `IPaymentRailProvider` interface. The shape of their transfer state machine (`RECEIVED → RESERVED → COMMITTED / ABORTED`) already matches DIRACO's transfer states and holds.

### TigerBeetle: high-integrity transaction processing

- **What it is:** a purpose-built financial transactions database:
  - double-entry, with debits and credits checked by the database;
  - two-phase pending transfers, deterministic, with strict serializability;
  - very high throughput;
  - a single binary, with an official .NET client.
- **Fit:**
  - Its model (accounts, transfers with `pending`, `post_pending`, `void_pending`, and the `debits_must_not_exceed_credits` flags) is close to what DIRACO's ledger already does in PostgreSQL with holds and database guards.
  - It needs a cluster of replicas (3 or 6) for production durability. It stores only integers and 128-bit ids; descriptions and references must stay in another database, which means a two-store design.
  - At Diraco Pay's current volume, PostgreSQL is far from its limits.
- **Decision:** don't install now. It is the candidate if transaction volume outgrows PostgreSQL. The `BankLedger` class is the one place to swap, and the Formance mirror pattern (copy, then compare) is how a migration would be checked.

### Apache Fineract: banking-core functionality

- **What it is:** a mature core-banking engine. It covers:
  - clients and groups;
  - loan products, with schedules, interest and delinquency;
  - savings and deposit products;
  - a general ledger with a chart of accounts and accounting rules;
  - accrual jobs, a REST API and multi-tenancy.
- **Fit:**
  - Diraco Pay today is payments, cards, crypto wallets and merchant acceptance, not lending or interest-bearing deposits.
  - Fineract is large: a Java 25 toolchain, Spring, its own database and scheduled jobs.
  - Its general ledger would be a third ledger to reconcile.
- **Decision:** don't install now. It is the candidate behind a core-banking adapter (`docs/banking/ROADMAP.md`, R4 in `backend/`) when DIRACO offers loans or savings and no partner bank provides the core.

### Kill Bill: subscription billing (mentioned in the master prompt)

- **What it is:** a subscription billing and invoicing platform. It covers catalogue, plans, entitlement, invoices, payment retries and a plugin system for gateways.
- **Fit:** useful if DIRACO sells subscriptions (for example a merchant plan with a monthly fee). Payments for those invoices could run through Hyperswitch.
- **Decision:** don't install. Revisit with the merchant-pricing decision.

## Licence obligations

- **Apache-2.0** (Hyperswitch, Mojaloop, TigerBeetle, Fineract, Kill Bill):
  - When a binary or image is *distributed*, keep its LICENSE and NOTICE.
  - Running it unmodified as a self-hosted service has no further obligation.
  - No Apache-2.0 code is copied into DIRACO's source.
- **MIT** (Formance): keep the copyright and licence notice with any copy distributed.
- **Attribution:** in [`backend/THIRD_PARTY_LICENSES.md`](../../backend/THIRD_PARTY_LICENSES.md).
- **Ownership:** DIRACO's own source code (site, backend, adapters) stays fully owned by DIRACO. The adapters talk to these services only over their public HTTP APIs.
