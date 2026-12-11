# Banking decisions

## D1 — Build on the existing .NET platform, not a new stack (11 Dec 2026)

The brief prefers Next.js, Spring, Python or Node "where appropriate" and forbids new technology without justification.
The repository already has a .NET 9 modular monolith with the pieces a ledger needs and that took the most effort to get
right: one permission engine, maker-checker approvals, a hash-chained audit trail guarded by the database, a
transactional outbox with a strict event catalogue, versioned migrations with database guards, and a double-entry
general ledger. A second stack would duplicate all of them and split audit and permissions. Decision: a `Banking`
module in the same application, PostgreSQL as the system of record, SvelteKit (`apps/web`) for the customer and ops UI
following `DESIGN.md`.

## D2 — A customer sub-ledger next to the general ledger

The general ledger (E2) is per legal entity with periods, drafts and posting approval: right for accounting, wrong for
thousands of customer movements per second. The banking sub-ledger has its own accounts and postings with running
balances and holds. Integration to the GL is a daily summary journal per currency (roadmap R3), the normal bank
pattern (sub-ledger → control accounts).

## D3 — Balances are derived, never stored

The account row keeps only a sequence number and a concurrency token. The balance is the last posting's running balance;
the database checks each running balance at commit. There is no code path that sets a balance.

## D4 — Pessimistic lock on the paying account, optimistic everywhere else

Load-testing 10 concurrent payments from one account with optimistic concurrency alone never overspent, but several
requests ran out of retries. Locking the debited accounts (`FOR UPDATE`, id order) serialises spending; receivers stay
optimistic (concurrency token + unique sequence) with retries. Result: exactly the affordable payments succeed and the
rest get `INSUFFICIENT_FUNDS`.

## D5 — Providers recommend, people decide

KYC, screening and monitoring create cases; only a person with `banking.compliance` publish, who isn't a member of the
customer and isn't an AI actor, closes them. No code path approves an identity or clears an alert automatically.

## D6 — Sandbox-only startup guard

`Banking:Mode` other than `sandbox` stops the application at startup. Production modes need adapters that don't exist
and approvals that haven't been given.

## D7 — Docs live in `docs/banking/`

`docs/architecture.md` and `docs/security.md` already exist; `docs/ARCHITECTURE.md` would collide with them on
case-insensitive file systems (macOS, Windows). The brief's document set lives in `docs/banking/`; the root files
(`AUDIT.md`, `PROGRESS.md`, …) are at the repository root as asked.

## D8 — Open-source core banking not adopted yet

Apache Fineract is the strongest candidate but adds a Java service, its own data model and operations burden. Until a
partner model is chosen (a sponsor bank often provides core banking), the sub-ledger is ours and Fineract stays a
candidate behind a future `ICoreBankingProvider`.
