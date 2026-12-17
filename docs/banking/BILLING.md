# Account plans and monthly fees

Sandbox only: a paid invoice is an entry in the Diraco ledger (customer account → Fees system account).
It is never proof that a bank has collected money.

## Plans

Plans live in the database (`BillingPlans`) and are seeded once from `BillingCatalog`. Staff change them
in the dashboard; the apps never hardcode prices: they read `GET …/billing/plans` and `GET …/billing/quote?plan=`.

| Plan | Audience | AED / month | Notable features |
|---|---|---|---|
| Student, Youth, Savings, Salary | personal | 0 | pay, receive, save, debit card |
| Private Basic | personal | 15 | + credit card, crypto wallet, transfers abroad |
| Joint, Multi-Currency | personal | 25 | joint holders / other currencies |
| Premium | personal | 150 | everything personal, priority support |
| Freelancer | business | 35 | POS, payment links, invoices |
| Business Basic | business | 49 | + multi-user |
| Business Pro | business | 99 | + multi-currency, dual approval, payroll |
| Corporate, Foundation, Government | institutional | agreed per contract | needs review before it starts |

Prices are illustrative. Every plan carries disclosures (frequency, first billing, collection, card, transfers,
FX margin, VAT, how changes work) that the app shows before the customer agrees.

**Features gate the product.** `BillingGate` refuses with `409 PLAN_FEATURE` when the active plan lacks it:
POS setup and selling (`pos`), virtual and physical cards (`virtual_cards`, `debit_card`), other currency
accounts (`multi_currency`) and crypto accounts (`crypto_wallet`). A customer without a plan is not gated.

## Lifecycle

1. **Choose.** `POST …/billing/subscription` needs `acceptTerms`, `acceptAutomaticCollection` and the
   `pricingVersion` the customer saw; a newer price returns `409 PRICE_CHANGED`. The agreed terms are stored
   with the subscription (`ConsentTermsJson`).
2. **Activate.** Needs a verified customer and an AED account. Review plans wait in `pending_review` until
   staff approve them with the agreed fee.
3. **Bill.** On the billing day (1–28, Gulf time) an invoice is made with idempotency key
   `billing:{subscription}:{period}`; it keeps the plan name, pricing version and amount of that moment.
   Free plans make no invoice.
4. **Collect.** Only if the available balance covers it. Otherwise the invoice fails and is retried on the
   policy's days (default 1, 3, 7) at 06:00, then becomes **overdue**. No overdraft, no late fee, no automatic
   closing. The customer can pay by hand at any time (`POST …/invoices/{id}/pay`).
5. **Change.** Upgrades and downgrades start at the next billing date, so a month is never paid twice.

Notifications: 3 days before (policy), on the billing day, on success, on failure. Each one is sent once
(`BillingNotifications.Key` is unique).

## Staff (`banking.billing`)

- read: plans, pricing history, policy, invoices, CSV export, summary, waivers, reviews
- manage: create and change plans (a reason is required; a price, feature or disclosure change bumps the
  pricing version and writes history; existing subscribers keep their agreed fee), retry policy, run billing
- update: waive an invoice, add or end a waiver / discount
- publish: approve a review plan with its fee

Every action is written to `BillingEvents` and the CMS audit log. `BillingPricingHistory`,
`BillingPaymentAttempts`, `BillingNotifications` and `BillingEvents` are append-only in PostgreSQL.

The `BillingWorker` runs every 5 minutes; turn it off with `Banking:BillingWorker=false`.

## Tests

`BillingIntegrationTests` (7): disclosure and consent, one charge per month, insufficient balance → retries →
overdue → manual pay without a negative balance, plan change timing, reprice / discount / waiver / export /
RBAC, review plans, plan gates, and the append-only check on PostgreSQL.
