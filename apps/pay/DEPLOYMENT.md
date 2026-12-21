# Diraco Pay: deployment (self-hosted, sandbox)

Everything below sets up the **sandbox**. Going live needs the approvals in [`backend/APPROVAL_REQUIRED.md`](backend/APPROVAL_REQUIRED.md) and the items in [COMPLIANCE_REQUIREMENTS.md](COMPLIANCE_REQUIREMENTS.md). Nothing here connects to a bank, card scheme, payment scheme or crypto network.

## Services

| Service | Needed | Image or source | Port (private network) |
|---|---|---|---|
| Pay site | yes | this repository, `pnpm build && node build` (adapter-node) | 3000 |
| DIRACO API | yes | `backend/Dockerfile` (.NET 9) | 5000 |
| PostgreSQL 16 (DIRACO) | yes | `postgres:16-alpine` | 5432 |
| Formance Ledger v2.4.19 and its PostgreSQL | optional (second ledger) | `ghcr.io/formancehq/ledger:v2.4.19`, MIT | 3068 |
| Hyperswitch router, PostgreSQL, Redis, Superposition | optional (card payments) | Hyperswitch's own compose at tag `2026.12.11.0`, Apache-2.0 | 8080 |

Only the Pay site and Diraco Diro (the checkout, repository ArabicDiraco/DiracoDiro) are public. The API is reached by those two sites; the webhook paths `/api/v1/diraco-pay/webhooks/hyperswitch`, `/webhooks/mollie` and `/webhooks/stripe` are reached by Hyperswitch, Mollie and Stripe. Nothing else is published.

## 1. Site, API and database

```bash
cd backend
docker compose up --build                  # PostgreSQL + API on :5000; migrations run at start
cd .. && cp .env.example .env              # fill in sign-in values and DIRACO_PAY_API_KEY = DIRACO_PAY_SERVICE_KEY
pnpm install && pnpm build && node build
```

Then deploy Diraco Diro from its own repository (see its README) with the same `DIRACO_PAY_API_URL` and `DIRACO_PAY_API_KEY`, and set `DIRO_URL` here to its address. Payment links and QR codes point there; `/l/{code}` on the Pay site redirects to it.

The API applies its migrations in order at start (`CmsSchemaMigrations` records each one). The integrations add `20261212_01_banking_integrations`: provider and refund columns on link payments, and the tables `BankLedgerExports` and `BankProviderEvents`. It is safe on an existing database; it was run on one with data.

## 2. Formance Ledger (optional)

```bash
cd backend
FORMANCE_ENABLED=true docker compose --profile ledger up --build
```

- **What starts:** Formance with its own PostgreSQL. The API creates the ledger `diraco` on first use and copies every transaction every 10 seconds.
- **Check:** `GET /api/v1/banking/ops/ledger/mirror` as an operations user should show `matches: true` and `waiting: 0`.
- **Without Docker:** build from source with `git clone --branch v2.4.19 https://github.com/formancehq/ledger && cd ledger && go build -o formance-ledger .` (go.mod asks for Go 1.26 with toolchain 1.27.3; `GOTOOLCHAIN=auto` fetches it). Then run `POSTGRES_URI=postgres://… ./formance-ledger serve --auto-upgrade --bind 127.0.0.1:3068`. Both were tested.
- **Security:** Formance v2 has **no authentication**. Keep port 3068 private: the compose file binds it to 127.0.0.1 only. Across hosts, put an authenticating proxy in front and set `Banking__Formance__Token`.

## 3. Hyperswitch (optional)

Hyperswitch is run from its own repository, unmodified:

```bash
git clone --depth 1 --branch 2026.12.11.0 https://github.com/juspay/hyperswitch
cd hyperswitch && docker compose up -d     # router :8080 with PostgreSQL, Redis, Superposition and migrations
```

The router needs Superposition (Juspay's config service) at start; their compose includes it. Before anything but local testing, change `admin_api_key`, `jwt_secret` and `master_enc_key` in `config/docker_compose.toml`.

Then create the merchant, an API key and a **test** processor. These are the calls used in testing; `ADMIN` is the router's `admin_api_key`, and the key `snd_…` comes back from the second call:

```bash
H=http://localhost:8080
# merchant
curl -X POST $H/accounts -H "authorization: admin-api-key=$ADMIN" -H 'content-type: application/json' \
  -d '{"merchant_id":"diraco_sandbox","merchant_name":"Diraco Pay sandbox","primary_business_details":[{"country":"AE","business":"default"}]}'
# API key for the DIRACO API (starts with snd_ in a sandbox router)
curl -X POST $H/api_keys/diraco_sandbox -H "authorization: admin-api-key=$ADMIN" -H 'content-type: application/json' \
  -d '{"name":"diraco-backend","expiration":"never"}'
# Hyperswitch's built-in test processor (no real card network)
curl -X POST $H/account/diraco_sandbox/connectors -H "api-key: $KEY" -H 'content-type: application/json' -d '{
  "connector_type":"payment_processor","connector_name":"pretendpay","test_mode":true,"disabled":false,
  "connector_account_details":{"auth_type":"HeaderKey","api_key":"test_key"},
  "payment_methods_enabled":[{"payment_method":"card","payment_method_types":[
    {"payment_method_type":"credit","card_networks":["Visa","Mastercard"],"minimum_amount":1,"maximum_amount":68607706,"recurring_enabled":true,"installment_payment_enabled":true}]}]}'
# a webhook signing key you know (Hyperswitch masks the generated one when you read it back)
WEBHOOK_KEY=$(openssl rand -hex 32)
curl -X POST $H/account/diraco_sandbox/business_profile/$PROFILE_ID -H "api-key: $KEY" -H 'content-type: application/json' \
  -d "{\"payment_response_hash_key\":\"$WEBHOOK_KEY\"}"
```

`PROFILE_ID` is `default_profile` from the merchant answer. Then start the API with:

```bash
HYPERSWITCH_ENABLED=true HYPERSWITCH_URL=http://<router>:8080 HYPERSWITCH_API_KEY=$KEY HYPERSWITCH_WEBHOOK_KEY=$WEBHOOK_KEY \
  docker compose up
```

The API refuses to start if Hyperswitch is on with a key that isn't `snd_` or `dev_`, or without a webhook key.

**Webhooks:** set the merchant's webhook URL to `https://<api-host>/api/v1/diraco-pay/webhooks/hyperswitch`. Hyperswitch refuses webhook URLs whose address is a private or loopback IP, so local development can't receive live webhooks. Card payments don't need them: DIRACO books a payment from Hyperswitch's direct answer, and webhooks only update statuses afterwards. The webhook endpoint was tested with webhooks signed exactly as Hyperswitch signs them.

## 3b. Mollie and Stripe: card and Wero on Diraco Diro (optional)

Payers of a payment link can pay **by card** (Stripe, or Mollie) and **with Wero** (Mollie, or Stripe) on Mollie's or
Stripe's own hosted page. Diro never sees card or bank details, and the provider keys stay in the API. Nothing is booked
until the provider says the payment is paid; then the business's account is credited with the amount minus the card fee
(1.5%), once, and the business sees it on Sales. Refunds on the Sales page go back through the same provider. Wero takes
euros only, so it shows only on EUR links. With neither provider on, card payments stay simulated (or go through
Hyperswitch) as before.

| Setting (environment) | Meaning |
| --- | --- |
| `Banking__Checkout__ReturnBaseUrl` | Diro's public address; payers come back to `{it}/l/{code}/done` |
| `Banking__Checkout__WebhookBaseUrl` | This API's public address (Mollie's webhook URL is sent with each payment) |
| `Banking__Checkout__CardProvider` / `WeroProvider` | Who takes each method when both are on (default `stripe` / `mollie`) |
| `Banking__Checkout__Mollie__Enabled`, `__ApiKey` | Mollie, with a `test_` key |
| `Banking__Checkout__Stripe__Enabled`, `__SecretKey`, `__WebhookSecret` | Stripe, with an `sk_test_` key and the endpoint's `whsec_` secret |

Keys come from the environment, never from a file in the repository. While banking runs in the sandbox the API refuses
to start with a live key (`live_`, `sk_live_`): live payments need licensed partners and the founder's approval.

- **Mollie:** in the Mollie dashboard switch on *Cards* and *Wero* (Wero is in beta at Mollie). No webhook to set up:
  each payment carries `https://<api-host>/api/v1/diraco-pay/webhooks/mollie`, and DIRACO reads the status back from Mollie.
- **Stripe:** in the Stripe dashboard switch on *Cards* and *Wero* (Settings → Payment methods), and add a webhook endpoint
  `https://<api-host>/api/v1/diraco-pay/webhooks/stripe` for `checkout.session.completed`,
  `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` and `checkout.session.expired`.
  Its signing secret is `Banking__Checkout__Stripe__WebhookSecret`.
- The payer's return to Diro also reads the status from the provider, so a payment is booked even when a webhook is late.

## 4. Checks after deploying

1. `GET /health` → `Healthy`.
2. Open a business, verify it in the ops console, make a payment link and pay it by card on Diraco Diro (`{DIRO_URL}/l/{code}`). The receipt's provider reference starts with `dp_`, and `GET /payments/{id}` on Hyperswitch shows `succeeded`.
3. Refund it on the Sales page. Hyperswitch shows the refund `succeeded`, and the business balance is back to where it was.
4. With Mollie or Stripe on: pay a EUR link with Wero on Diro using the provider's test page. Diro waits, then shows the receipt; the business's EUR account has the amount minus 1.5%.
5. `POST /api/v1/banking/ops/ledger/reconcile` → `balanced: true`. `GET /api/v1/banking/ops/ledger/mirror` → `matches: true`.

## Tests

```bash
pnpm test && pnpm check                                   # site
cd backend && dotnet test                                 # unit + integration (in-memory database)
ARABICDIRACO_TEST_POSTGRES="Host=…;Username=…;Database=postgres" dotnet test tests/ArabicDiraco.IntegrationTests   # on PostgreSQL
```

The integration tests use stand-ins with Hyperswitch's and Formance's API behaviour (`BankingProviderIntegrationTests.cs`). The real services were exercised as described in [docs/integrations/OSS_EVALUATION.md](docs/integrations/OSS_EVALUATION.md).
