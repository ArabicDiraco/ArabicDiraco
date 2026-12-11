# Known limitations — Arabic Diraco banking

1. **Sandbox only.** No licensed partner, no real money, no real customers, no real cards, no real transfers. The API
   refuses to start in any other mode.
2. **Not a bank.** Arabic Diraco holds no banking, payment or stored-value licence.
3. **Compliance values are placeholders.** Thresholds, the (empty) high-risk country list, risk weights and fees are
   engineering defaults. A compliance officer must set them; an MLRO and written policies are needed.
4. **Sandbox providers** decide nothing real: KYC and screening results are simulated by name patterns; FX rates are
   fixed (only the AED/USD peg is real).
5. **No strong customer authentication** (MFA, step-up for payments, device binding). Payments rely on the platform
   session.
6. **No scheduled jobs yet**: expired FX quotes are refused on use but not marked expired; card holds have an expiry
   date but nothing releases them automatically; reconciliation runs on demand only.
7. **FX quote locked at creation**: if an exchange waits for compliance review, it executes at the original quote.
8. **External payment fee isn't refunded on a return** (stated to the customer).
9. **No GL integration yet**: the sub-ledger doesn't post summaries to the general ledger (R3).
10. **No signed webhooks**: rail and card outcomes are recorded through permission-checked ops endpoints that stand in
    for provider callbacks.
11. **In-memory development database** has no database guards and no row locks; the guarantees in
    `docs/banking/ARCHITECTURE.md` hold on PostgreSQL.
12. **Personal data** isn't field-encrypted; no retention, export or erasure workflow yet.
13. **Statement size**: at most 1,000 lines per request (the response says when it was cut).
14. **Balances per account** are read one query per account; fine for a handful of accounts, needs a set-based query
    for large business customers.
15. **The older creator-monetisation ledger** (`FinancialTransaction`) is separate from banking; whether to consolidate
    is an open design question.
16. **No backups, restores, monitoring or alerting** exist because nothing is deployed.

17. **Web banking gaps**: card-hold capture/release and reversal requests aren't in the operations console yet (API and
    the admin approval queue only); no live quote countdown (the expiry time is shown and the API refuses an expired
    quote); the Operations link is shown to everyone and the API answers 403 to those without access.
18. **Style tokens are copied** from `apps/web` into `apps/banking` (D9) and must be kept in step by hand.
