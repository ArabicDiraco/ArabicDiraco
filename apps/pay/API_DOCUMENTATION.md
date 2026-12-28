# Diraco Pay: API

The DIRACO API (`backend/`) serves everything under `/api/v1`. While it runs, the full contract with request and response schemas is at `/swagger` in Development. Errors always look like `{ "success": false, "error": { "code", "message", "details" } }`. Amounts are strings in major units (`"125.50"`); the API stores them as integers in minor units.

## Who calls what

| Caller | Authentication | Endpoints |
|---|---|---|
| Pay site server | `X-Diraco-Pay-Key: <service key>` | `/api/v1/diraco-pay/*` (sessions, invoice receipts, payment links for payers) |
| Pay site server, for a signed-in payer | `Authorization: Bearer <banking token>`, from `POST /api/v1/diraco-pay/session` | `/api/v1/banking/*` |
| Operations staff | Platform sign-in plus `banking.*` permissions | `/api/v1/banking/ops/*` |
| Hyperswitch | `X-Webhook-Signature-512` (HMAC-SHA512 of the body) | `POST /api/v1/diraco-pay/webhooks/hyperswitch` |

Every request that moves money takes an idempotency key (body `idempotencyKey` or header `Idempotency-Key`). A repeat with the same key returns the first result.

## Customers: `/api/v1/banking/customers/{customer}/…`

| Method and path | What it does | Who (member role) |
|---|---|---|
| `GET /api/v1/banking/customers`, `POST /api/v1/banking/customers` | Your memberships; open a personal or business customer (stays *being checked* until KYC or KYB is verified) | signed in |
| `GET overview`, `GET accounts`, `POST accounts` | Overview; accounts and wallets; open an account (AED, EUR, USD, GBP) or a wallet (USDC, BTC, ETH) | any; opening: owner or admin |
| `GET activity`, `GET accounts/{id}/statement` | Activity (paged); statement (CSV) | any |
| `GET accounts/{id}/receive`, `POST accounts/{id}/simulate-deposit` | Account number or wallet addresses; sandbox crypto deposit | any |
| `GET/POST beneficiaries`, `DELETE beneficiaries/{id}` | Saved bank accounts (IBAN) | initiator and up |
| `POST quotes` | Exchange price, valid for a short time | initiator and up |
| `GET/POST transfers`, `POST transfers/{id}/approve`, `…/reject`, `…/cancel` | Internal, bank (IBAN), crypto and exchange transfers; second approval above the business's threshold | initiator; approver for approve and reject |
| `GET/POST cards`, `PUT cards/{id}/design`, `POST cards/{id}/freeze`, `…/unfreeze`, `…/activate`, `…/cancel`, `POST cards/{id}/simulate-payment` | Cards (tokens only), the look a cardholder made (`design`, see `packages/card-studio`; a physical card keeps the one it was printed with) and a sandbox card purchase | any; ordering a card: owner or admin |
| `GET/POST/PATCH/DELETE members` | Team and roles | owner or admin |
| `GET/POST payment-links`, `POST payment-links/{id}/cancel` | Payment links (one payment) and QR codes (reusable) | initiator and up |
| `GET sales`, `GET sales/payments` | Sales totals (refunds left out), sales per day, every payment with fee, provider and refund status | any |
| `POST sales/payments/{id}/refund` | **New.** Full refund of a card sale: through Hyperswitch when it processed the payment. Body: `{ "reason"? }`. Errors: `ALREADY_REFUNDED`, `REFUND_NOT_AVAILABLE` (crypto sales), `REFUND_FAILED`, `PAYMENT_SWITCH_UNAVAILABLE` (503), or not enough money on the account | owner, admin, approver |
| `GET notifications`, `POST notifications/read` | In-app notifications | any |

## Payers: `/api/v1/diraco-pay/…` (service key)

| Method and path | What it does |
|---|---|
| `GET links/{code}` | What a payer sees: title, business display name, amount, accepted methods, crypto prices. Never an account number. |
| `POST links/{code}/pay` | Pays a link. Body: `{ method: "card" \| "crypto", payerName, payerEmail?, amount? (open links), asset?, network?, idempotencyKey }`. 201 with the receipt. With Hyperswitch on, a card payment is booked only when Hyperswitch reports `succeeded`, and the receipt's `providerReference` is the Hyperswitch `payment_id`. Errors: `LINK_NOT_PAYABLE`, `PAYMENT_NOT_COMPLETED` (declined or unfinished; nothing booked), `PAYMENT_SWITCH_UNAVAILABLE` (503; nothing charged or booked). |
| `POST session` | Exchanges the payer's auth.diraco.com id for a banking token. |
| `POST receipts`, `GET receipts`, `GET receipts/{number}` | DIRACO invoice receipts (test mode). |
| `POST webhooks/hyperswitch` | **New.** Hyperswitch webhooks; no service key, the signature is required (see below). |

### Hyperswitch webhook

- **Signature:** `X-Webhook-Signature-512` = lowercase or uppercase hex of HMAC-SHA512(raw body, the profile's `payment_response_hash_key`). The key goes in `Banking:Hyperswitch:WebhookKey`.
- **Answers:**
  - `200 { received: true, outcome }`, where `outcome` is one of:
    - `matched`: the provider status of a known sale was updated;
    - `unmatched`: kept for operations, nothing booked;
    - `ignored`: another event type;
    - `duplicate`: this `event_id` was already received.
  - `401 BAD_SIGNATURE`: missing or wrong signature.
  - `404`: Hyperswitch is not switched on.
- **Body:** Hyperswitch's own outgoing webhook: `{ event_id, event_type, content: { type: "payment_details" | "refund_details", object: { payment_id, refund_id?, status } } }`.

## Operations: `/api/v1/banking/ops/…`

Existing endpoints: summary; customers, accounts and status; KYC/KYB and monitoring cases and decisions; transfers and the sandbox rail outcome; card holds; sandbox funding; system accounts; postings; `POST ledger/reconcile`.

| Method and path | What it does | Permission |
|---|---|---|
| `GET ledger/mirror` | **New.** The copy of the ledger in Formance. Response: `{ enabled, target: "formance", sent, failed, waiting, lastError, lastSentAtUtc, matches, accountsCompared, mismatches: [{ address, asset, diraco, formance }], compareError }`. `matches` is true when every account and asset holds the same balance in both ledgers over everything copied. | `banking.ledger` read |
| `GET provider-events?outcome=` | **New.** The last 200 Hyperswitch events: event id, type, object id, status, outcome. Filter `unmatched` to find payments DIRACO doesn't know. | `banking.payments` read |

## Configuration of the integrations

| Setting (environment form) | Default | Meaning |
|---|---|---|
| `Banking__Hyperswitch__Enabled` | `false` | Card payments on links go through Hyperswitch |
| `Banking__Hyperswitch__BaseUrl` | `http://127.0.0.1:8080` | Hyperswitch router (private network) |
| `Banking__Hyperswitch__ApiKey` | — | Merchant API key; must start with `snd_` or `dev_` while banking is a sandbox |
| `Banking__Hyperswitch__WebhookKey` | — | The business profile's `payment_response_hash_key` |
| `Banking__Hyperswitch__ProfileId` | — | Optional business profile |
| `Banking__Formance__Enabled` | `false` | Copy every ledger transaction to Formance |
| `Banking__Formance__BaseUrl` | `http://127.0.0.1:3068` | Formance Ledger v2 (private network) |
| `Banking__Formance__Ledger` | `diraco` | Ledger name; created on first use |
| `Banking__Formance__Token` | — | Optional bearer token for an authenticating proxy in front of Formance |
| `Banking__Formance__IntervalSeconds`, `BatchSize` | `10`, `100` | How often and how many to copy |

The banking API in more detail: [`backend/docs/banking/API.md`](backend/docs/banking/API.md).

## DIRO payment platform (`/api/v1/diro`)

Payments through Mollie and Stripe (iDEAL, Wero via Mollie, Bancontact, cards, Apple Pay, Google Pay) with merchant API
keys, signed webhooks, payment links and requests, and an append-only memo ledger. Full reference, architecture,
deployment and security notes: `DiracoDiro/docs/DIRO_*.md` (repository ArabicDiraco/DiracoDiro). Dashboard:
`/dashboard/online`; staff operations: `/admin`.
