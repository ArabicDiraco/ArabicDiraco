# Banking tests

Run from the repository root (the projects target .NET 9; with a newer SDK set `DOTNET_ROLL_FORWARD=Major`):

```
dotnet test tests/ArabicDiraco.UnitTests
dotnet test tests/ArabicDiraco.IntegrationTests                       # in-memory database
ARABICDIRACO_TEST_POSTGRES="Host=localhost;Username=postgres;Password=…" \
  dotnet test tests/ArabicDiraco.IntegrationTests                     # each run creates and drops its own database
```

## Unit — `BankingRulesTests` (12 tests, 26 cases)

Money parsing and formatting per currency precision, refusal of malformed amounts, conversion rounding and spread,
Luhn account numbers, IBAN mod-97, BIC shape, the transfer state machine, risk scoring, every monitoring rule, case
outcomes per type, sandbox providers never returning card numbers, and the sandbox-only startup guard.

## Integration — `BankingIntegrationTests` (13 tests, over HTTP)

1. Customers move money only after a person verifies them; rejected customers are restricted.
2. Personal registration: 18+, one personal customer per user, privacy between users.
3. Internal transfers: balanced, idempotent (same key returns the same transfer; reused key with another body refused),
   never overdraw, decimals enforced, statement and CSV, receiver notified, reconciliation clean.
4. Exchange: quote with spread, used once, nets to zero per currency.
5. External payments: IBAN check, hold until the rail settles, fee, failure releases, return compensates.
6. Business dual approval: initiator can't approve, approver can, reject and cancel release the hold, last owner kept.
7. Monitoring: large payment held for review; cleared completes, confirmed rejects and opens a SAR review.
8. Screening: a matching beneficiary sends payments to review; confirmed match removes it.
9. Cards: no card data in responses, freeze declines, limits, idempotent authorisation, capture through the ledger.
10. Reversals only through an approval by a second person, once.
11. Access: ops endpoints need permissions, customers see only their own, customer file views are audited, frozen accounts can't send.
12. **PostgreSQL**: 10 concurrent payments of 20 from an account holding 100 → exactly 5 succeed, the rest
    `INSUFFICIENT_FUNDS`, balance exactly 0.
13. **PostgreSQL**: direct SQL can't update, delete or truncate postings/transactions, change an account's currency,
    lower its sequence, or insert a one-sided posting.

Most tests end with a reconciliation that must report no issues.

## Web banking — `apps/banking`

- `pnpm --filter @arabicdiraco/banking check` (svelte-check) and `test` (vitest, 13 tests: money formatting as text,
  amount input, translations complete in Arabic, safe redirects after sign-in, error parsing).
- `scripts/e2e.mjs`: Playwright walk against a running API, web banking and admin, 36 checks: sign-in cookies are httpOnly and
  SameSite=Strict; sandbox notice on every page; registration; KYC decided by an officer in the admin; sandbox funding from the admin ledger; internal,
  FX (quote first) and external payments; card issue and freeze; statement and CSV; Arabic RTL; dark theme; customers
  get 403 on operations; rail outcome in the admin; reversal requested by one admin and approved by another under
  Approvals, then visible in the ledger; reconciliation balanced; sign-out clears cookies. Writes the screenshots in
  `docs/screenshots/banking` when `SHOTS` is set.

## Results on 11 Dec 2026

- Web banking: svelte-check 0 errors, vitest 13/13, end-to-end 36/36 against PostgreSQL 16; admin vitest 9/9 and build.
- Unit: 434/434 (whole project).
- Integration: 150/150 in memory and 150/150 on PostgreSQL 16 (whole project); the banking suite passed three runs in a
  row on PostgreSQL.
