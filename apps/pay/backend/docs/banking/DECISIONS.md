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

## D9 — Web banking is its own app, `apps/banking`

`apps/web` signs people in through central SSO with sessions that the .NET API can't verify, so it can't call the
banking API as the customer. Rather than bridge two session systems, web banking is a separate SvelteKit app on its
own origin (`apps/banking`, port 3005):

- sign-in through `/api/v1/auth/login`; access and refresh tokens in httpOnly, SameSite=Strict cookies (Secure over
  HTTPS), refreshed a minute before expiry, revoked on sign-out;
- every API call runs in server load functions and form actions, so no token or API URL reaches the browser; forms work
  without JavaScript;
- a strict CSP with no third-party origins, `no-store` caching, `noindex`;
- the house style from `apps/web/src/app.css` (DESIGN.md) copied with the same class names, plus a neutral dark theme;
  English and Arabic (RTL) by cookie;
- one idempotency key per payment form shown, renewed after a failed attempt.

Trade-off: the style tokens exist twice. If a shared UI package is created later, both apps should use it.

## D10 — The operations and compliance console lives in the admin app

Staff already sign in to the admin (`apps/admin`, Nuxt), which has the approval queue, roles and audit log. The banking
console therefore lives there, not in `apps/banking`:

- the banking module declares its navigation (`BankingPlatform.Navigation`), so the admin sidebar shows a **Banking**
  group (overview, customers, compliance cases, transfers, ledger) only to people whose role grants the matching
  `banking.*` read permission; the API still checks every call;
- the admin calls the API through the SDK (`client.bankingOps`); funding sends an idempotency key per attempt;
- reversals are requested from the transfers page through the approval engine (`banking.reverse`) and approved by a
  second person under Security → Approvals;
- `apps/banking` is customer-only; its `/ops` pages were removed.
