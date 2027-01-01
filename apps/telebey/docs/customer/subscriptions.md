# Customer Subscription Management

Customer subscription management across Web, iOS, and Android uses `/api/v1/subscriptions` backed by `src/lib/server/global/subscriptionEngine.ts` (zero duplicated client-side state machines).

## Supported Operations

- **View Subscriptions & Status:** Lists active, assigned, suspended, expired, and canceled subscriptions with renewal dates, lifecycle model (`prepaid`, `postpaid`, `recurring`, `one_time_data`, `business`, `travel`), and `providerActivationConfirmed`.
- **Plan Changes & Additional Packages:** Eligible upgrades/changes and top-ups route through `POST /api/v1/subscriptions` (`action: 'change_plan' | 'renew'`).
- **Auto-Renewal & Cancellation Requests:** Customers manage `autoRenew` or request cancellation (`action: 'cancel'`) with full audit history retrievable via `GET /api/v1/subscriptions?historyFor=<id>`.
- **Confirmed Usage Sync:** Usage reads directly from authoritative carrier sync records; estimated data is never labeled as confirmed.
