# Banking database

Migration `20261211_11_banking_core` (in `CmsMigrator`, never edited once shipped). PostgreSQL 16 in tests; the API
also runs on the EF in-memory provider for development, where the database guards don't exist (the application-level
checks still do).

| Table | Purpose | Notes |
|---|---|---|
| `BankCustomers` | Personal and business customers | `Reference` unique; `IsSynthetic` always true in sandbox; status, verification, risk |
| `BankCustomerMembers` | Who may use a customer, with which role | unique active (customer, user) |
| `BankAccounts` | Customer and system accounts | `Number` unique; `Sequence` = last posting; `Version` concurrency token; guard: identity fields immutable, sequence only grows, closed stays closed, no delete |
| `BankTransactions` | Balanced groups of postings | `Reference` and `IdempotencyKey` unique; one reversal per original; append-only |
| `BankPostings` | Signed minor-unit movements | unique (account, sequence); append-only; deferred commit check (gap, running balance, currency, non-negative customer balance, ≥2 postings, zero sum per currency) |
| `BankHolds` | Reserved money | amount/account immutable; active → released/captured only; no delete |
| `BankBeneficiaries` | Payees | IBAN (mod-97 checked), BIC, screening status |
| `BankFxQuotes` | Quotes | rates `numeric(28,10)`; used once; expire after 30 s by default |
| `BankTransfers` | Payment instructions and their state | unique (customer, idempotency key); request hash; `Version` token |
| `BankTransferEvents` | State history | append-only |
| `BankCards` | Cards | provider token and last four only; never a card number or CVV |
| `BankComplianceCases` | KYC/KYB, screening, monitoring, SAR review | evidence JSON, decision, decider |
| `BankNotifications` | In-app messages | never sent outside the app in sandbox |

Money: `bigint` minor units everywhere (AED/EUR/USD/GBP 2 decimals, KWD/BHD 3, JPY 0). Rates: `numeric(28,10)`.
Conversions round half away from zero, once.

Retention, encryption at rest, backups and restores: not set up (no production environment exists). See
`KNOWN_LIMITATIONS.md`.
