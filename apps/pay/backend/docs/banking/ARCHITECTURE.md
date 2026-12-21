# Arabic Diraco banking — architecture

Arabic Diraco is **not a licensed bank**. The banking module is built so regulated activities run through licensed
partners behind provider interfaces. Until the founder approves a partner, everything runs in **sandbox mode** with
synthetic customers and simulated money (`APPROVAL_REQUIRED.md`).

## Where it lives

The module is part of the existing .NET 9 modular monolith (see `DECISIONS.md`, D1):

```
src/ArabicDiraco.Domain/Entities/BankingEntities.cs        entities
src/ArabicDiraco.Application/Banking/
  BankingModel.cs        vocabulary, state machine, options, money, identifiers, risk and monitoring rules
  BankingProviders.cs    provider interfaces + sandbox implementations
  BankLedger.cs          the posting engine: the only code that changes a balance
  BankTransferEngine.cs  transfer state machine: monitoring, dual approval, execution, rail results, returns
  BankingService.cs      customer banking (membership-based access)
  BankingOpsService.cs   operations, compliance, support, reconciliation (permission-based access)
  BankingPlatform.cs     module registration, approval operation, DI with the sandbox-only guard
src/ArabicDiraco.Infrastructure/Persistence/Cms/CmsMigrator.cs   migration 20261211_11_banking_core + DB guards
src/ArabicDiraco.Api/Controllers/v1/BankingControllers.cs       /api/v1/banking and /api/v1/banking/ops
```

It reuses the platform's existing services instead of duplicating them:

| Concern | Reused platform piece |
|---|---|
| Staff permissions (RBAC) | `CmsAccessService` with resources `banking.customers`, `banking.compliance`, `banking.payments`, `banking.cards`, `banking.ledger` |
| Maker-checker | The approval engine (`banking.reverse` operation, high impact; requester can't approve) |
| Audit trail | `CmsAudit` → hash-chained, database-guarded audit log |
| Events | Transactional outbox with the event catalogue (8 `banking.*` events, strict schemas, no personal data in payloads) |
| Legal entity | A customer is booked on the platform's active legal entity (E1) |

## The sub-ledger

- **Accounts**: customer accounts (`ADC` + 12 digits + Luhn digit) and system accounts per currency
  (`settlement`, `fx-position`, `fees`, `sandbox-funding`). Only system accounts may go negative.
- **Transactions** group **postings**. A posting is signed minor units on one account in that account's currency, with
  the account's next sequence number and the running balance after it. Every transaction nets to zero per currency.
- **Balances are never stored or edited.** The ledger balance is the last posting's running balance; the available
  balance subtracts active **holds** (money reserved for pending transfers and card authorisations).
- Corrections are **compensating transactions** (`reversal`, `external_return`) that point at the original.

```
customer pays 100 AED to another customer          external payment of 100 AED, fee 10 AED, after settlement
  A (customer)   -100 AED                            A (customer)        -100 AED
  B (customer)   +100 AED                            settlement AED      +100 AED
                                                      A (customer)         -10 AED
exchange 398 AED → 99.50 EUR                          fees AED             +10 AED
  A AED          -398.00   fx-position AED +398.00
  fx-position EUR -99.50   A EUR            +99.50
```

## Consistency

- One unit of work per operation: the transfer, its state event, postings, holds, cases, notifications, audit rows
  and outbox events are saved in one database transaction (`BankLedger.AtomicAsync`).
- **Locking**: before reading balances, the accounts money leaves from are locked (`SELECT … FOR UPDATE`, in id order).
  Account rows also carry a concurrency token and every posting has a unique `(account, sequence)`. A write conflict
  (token, unique key, deadlock, serialization failure) rolls back and retries from a clean state, up to 6 times.
- **Idempotency**: payments need an idempotency key, unique per customer; a retry returns the first transfer, and the
  same key with a different request is refused (`IDEMPOTENCY_KEY_REUSED`). Every banking transaction has a unique key,
  so the same money movement can't post twice even if two processes race.
- **Database guards (PostgreSQL)**: postings, transactions and transfer events are append-only (also no TRUNCATE);
  an account's number, currency, owner, kind and overdraft rule never change and its sequence only grows; holds keep
  their amount and stay closed once closed. A deferred constraint trigger checks at commit that each posting follows the
  previous one without a gap, carries the right running balance and currency, keeps a customer account at or above zero,
  and belongs to a transaction of at least two postings that nets to zero per currency.
- The application refuses updates and deletes of transactions, postings and transfer events too (`SaveChangesAsync`).

## Transfer state machine

```
created ─┬─► compliance_review ─┬─► pending_approval ─┬─► completed (internal, fx)
         │                      │                     ├─► processing ─┬─► completed ──► returned
         ├─► pending_approval   ├─► processing        ├─► rejected    └─► failed
         ├─► processing         ├─► completed         └─► cancelled
         ├─► completed          └─► rejected
         └─► rejected
```

1. **Created**: request validated, the amount plus fee is held.
2. **Monitoring** (once): large amount, velocity, screened or new beneficiary, high-risk customer or country → a
   monitoring case and `compliance_review`. A compliance officer clears (continue) or confirms (reject, release, open a
   suspicious-activity review).
3. **Business dual approval**: at or above the business's threshold, a second authorised user (owner, admin or
   approver, not the initiator) must approve.
4. **Execution**: internal and FX post immediately; external goes to the payment rail (`processing`) and completes
   only when the rail reports settlement. Failures release the hold; returns post a compensating transaction.

Every state change writes an append-only `BankTransferEvent`, an audit entry and a `banking.transfer.status_changed`
event.

## Compliance

Providers recommend; **people decide**. Registration runs KYC/KYB and screening through the providers and opens a case;
a compliance officer (not a member of the customer, and never an AI actor) verifies or rejects. Screening matches,
monitoring alerts and suspicious-activity reviews are cases with severity, assignment, escalation and a recorded
decision. Filing a report with the FIU happens outside the platform; the platform records that it was filed.

## Frontends

- Customer web banking: `apps/banking` (SvelteKit, port 3005, decision D9). It signs in against
  `/api/v1/auth/login`, keeps the tokens in httpOnly SameSite=Strict cookies and calls the API only from its server,
  so no token reaches the browser. Customer pages are under `/c/{reference}`.
- Operations and compliance console: the admin app (`apps/admin`, pages under `/banking`, decision D10), shown in the
  sidebar's Banking group to staff with `banking.*` permissions; the API decides access on every call.
