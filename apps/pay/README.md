# Diraco Pay

Diraco Pay, meant for **pay.diraco.com**: the Diraco banking app (accounts, card, crypto wallets for USDC, BTC and ETH, send and receive, exchange) and the place to pay DIRACO invoices. SvelteKit, in the Arabic Diraco house style. Everything banking runs on the backend in `backend/`, **in the sandbox**: no real money or crypto moves.

Platform documents: [ARCHITECTURE.md](ARCHITECTURE.md) · [API_DOCUMENTATION.md](API_DOCUMENTATION.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [SECURITY.md](SECURITY.md) · [COMPLIANCE_REQUIREMENTS.md](COMPLIANCE_REQUIREMENTS.md) · [ROADMAP.md](ROADMAP.md) · [open-source evaluation](docs/integrations/OSS_EVALUATION.md)

## Pages

| Address | Page | File |
|---|---|---|
| `/` | Home: hero with phone mock-up, what you can pay with, guides slider (newest blog posts), three columns, two picture-and-text sections | `src/routes/+page.svelte` |
| `/app` | Get the App: install Diraco Pay on the home screen (web app, `static/manifest.webmanifest`); linked from the navbar on phones and from the footer | `src/routes/app/+page.svelte` |
| `/pay` | How paying works, with a screenshot of the app and Get the App. (The old web form is still at this address for direct POSTs and `/pay/review`.) | `src/routes/pay/` |
| `/pay/review` | Step 2: check the details, confirm or change | `src/routes/pay/review/` |
| `/payments/{id}` | Step 3: receipt (printable) | `src/routes/payments/[id]/` |
| `/payments` | How My payments works, with a screenshot of the app | `src/routes/payments/` |
| `/authentic` | **AUTHENTIC** overview: 6 core screens, authenticator, approvals, devices and identity | `src/routes/authentic/+page.svelte` |
| `/authentic/how-it-works` | How AUTHENTIC works: passwordless email + passkey sign-in, offline TOTP codes, QR scanner and architecture | `src/routes/authentic/how-it-works/+page.svelte` |
| `/authentic/approvals` | *Log in with AUTHENTIC* (`qr` & `app` channels), match code and PSD2 dynamic linking | `src/routes/authentic/approvals/+page.svelte` |
| `/authentic/identity` | On-device ID/passport MRZ scan, EU Digital Identity Wallet and government-only Secure Browser | `src/routes/authentic/identity/+page.svelte` |
| `/authentic/security` | Trusted Devices, ES256/refresh rotation, OWASP MASVS / PSD2 controls and launch readiness | `src/routes/authentic/security/+page.svelte` |
| `/blog`, `/blog/{slug}` | Blog: posts written in the admin panel (see below) | `src/routes/blog/`, `src/lib/server/blog.ts` |
| `/dashboard` | After sign-in. **Personal**: an account summary of the chosen account (this month's statement: balance on the 1st, money in and out, reserved, available; the card and what it can spend), Recent activity (pending and posted) and Statements (monthly CSV downloads) as tabs, Common actions and the list of accounts and wallets. Phones: one column, card first, with a Send money button. **Business**: sales today, 7 days and month, sales per day, Get paid, latest sales, payments waiting for approval, balances. Before there is a banking customer: the form to open a Diraco account; while it's checked: a waiting message | `src/routes/dashboard/`, `src/lib/components/bank/PersonalOverview.svelte`, `src/routes/dashboard/statement/`, `BusinessHome.svelte` |
| `/dashboard/switch` | Personal / Business switch (POST); the choice is kept in a cookie and checked against the payer's memberships | `src/routes/dashboard/switch/` |
| `/dashboard/business` | Open a business account (checked by the team first: KYB) | `src/routes/dashboard/business/` |
| `/dashboard/get-paid` | Business: payment links (one payment) and QR codes (any number of payments); copy, share, print the QR, switch off | `src/routes/dashboard/get-paid/` |
| `/dashboard/sales` | Business: totals, sales per day, every payment, filter per link; owners, admins and approvers refund card sales in full (refunded sales leave the totals) | `src/routes/dashboard/sales/` |
| `/dashboard/team` | Business: people and roles (owner, admin, approver, initiator, viewer), second approval from an amount | `src/routes/dashboard/team/` |
| `/l/{code}` | Redirects to the checkout on Diraco Diro (`DIRO_URL`, repository ArabicDiraco/DiracoDiro), so links printed earlier keep working | `src/routes/l/[code]/` |
| `/dashboard/accounts` | Accounts and wallets; open a money account (AED, EUR, USD, GBP) or a crypto wallet (USDC, BTC, ETH) | `src/routes/dashboard/accounts/` |
| `/dashboard/send` | Send: to a Diraco account, to a bank (IBAN beneficiary), crypto to a wallet address (with network), Exchange (price first, then confirm) | `src/routes/dashboard/send/` |
| `/dashboard/receive` | Account number, or the wallet's address per network with Copy; sandbox test deposit for crypto | `src/routes/dashboard/receive/` |
| `/dashboard/card` | Order a virtual or physical card (with an own design, or the white one), freeze/unfreeze, activate, cancel; sandbox test card payment | `src/routes/dashboard/card/`, `src/lib/components/bank/CardFace.svelte` |
| `/dashboard/card/design` | The 3D card maker: pattern, colours, finish, sticker and background; save it as a picture or a video. `?card={id}` changes the look of a virtual card, `?design={text}` starts with a design. The name is the one the bank prints, and the digits of a card are never on a picture people save | `src/routes/dashboard/card/design/`, `src/lib/card.ts`, `packages/card-studio` |
| `/dashboard/activity` | Banking activity: a table on desktop, by day on phones; filter per account, page by page | `src/routes/dashboard/activity/` |
| `/dashboard/receipts` | Invoices: every DIRACO invoice receipt as a slip | `src/routes/dashboard/receipts/` |
| `/dashboard/profile` | Account details, account settings, sign out | `src/routes/dashboard/profile/` |
| `/help` | Questions and answers, contact. `/help#q2` opens question 2 | `src/routes/help/+page.svelte` (questions in `src/lib/help.ts`) |
| `/search?q=…` | Results of the navbar search bar: your receipts (by receipt or invoice number, name, note), Help answers and pages | `src/routes/search/`, `src/lib/search.ts` |

Shared parts: header (logo only, menu, SmartSearch from the main site, person icon with My payments and Help), footer, step indicator and test-mode notice in `src/lib/components/`. Styles in `src/app.css` (same tokens as `apps/web/src/app.css`). Checks on the form fields in `src/lib/payment.ts`.

## Logos

From the brand kit (`ArabicDiraco.kitpack`): navbar logo `static/brand/arabic-diraco-logo.svg` (kit `logo/svg`), person icon `static/icons/user.png` (the blue icon of the main site, `apps/web/static/icons/user.png`), app icon, favicons and home-screen icon from the logo mark (kit `icon/svg/arabic-diraco-mark.svg`).

## Sign-in (auth.diraco.com)

The person icon in the navbar signs in at the central DIRACO auth platform, the same flow as `apps/diraco` (`@prysel/sso`, authorization code with PKCE): `/login` → `/auth/login` → auth.diraco.com → `/auth/callback` → back to the same page. Signed in, the icon opens a menu with the name and email, My payments, Help, Account settings (on auth.diraco.com) and Sign out (also signs out centrally). The Pay form fills in name and email. The session is an encrypted HttpOnly cookie (`diraco_pay_session`); no passwords or tokens are kept.

Needs, server-side only (see `.env.example`): `AUTH_BASE_URL`, `AUTH_APP_ID` (`diraco-pay`), `AUTH_CLIENT_SECRET`, `SESSION_SECRET` (32+ characters), and `PUBLIC_SITE_URL=https://pay.diraco.com`. Register the app once in the auth repo with callback `https://pay.diraco.com/auth/callback`. Without these, the icon shows "Sign-in is unavailable".

## Blog (written in the admin panel)

Write a post in the admin panel under **News** and give it the tag **`diraco-pay`**. Diraco Pay reads published posts from the public news API (the same one diraco.com uses): `GET /api/v1/news?tag=diraco-pay` and `GET /api/v1/news/{slug}`. Set `ARABICDIRACO_API_URL` to that API. No key is needed. When the API cannot be reached, the blog shows "No posts yet" and the home page shows the built-in guides.

## Backend (`backend/`)

The complete DIRACO API (.NET) lives in this repository under [`backend/`](backend/README.md), with a Diraco Pay module for receipts. The site talks to it server-side only (`src/lib/server/store.ts`):

| Setting (site `.env`) | Effect |
|---|---|
| `DIRACO_PAY_API_KEY` empty | The site works on its own: receipts are kept only in a cookie on the payer's browser |
| `DIRACO_PAY_API_KEY` + `DIRACO_PAY_API_URL` set | Confirming records the receipt in the backend (`POST /api/v1/diraco-pay/receipts`, same draft = same receipt). A signed-in payer sees every receipt of their DIRACO account on any device (My payments, dashboard, search); signed out, only the receipts on this browser |

Use the same key in the backend as `DiracoPay__ServiceKey`. If the backend can't be reached, confirming shows an error (nothing is paid) and lists fall back to this browser's receipts.

## Banking (sandbox)

The banking pages call the backend's banking API (`/api/v1/banking/...`) from the site's server only (`src/lib/server/bank.ts`). The browser never sees the service key or a banking token.

- **Sign-in link:** with the service key, the site exchanges the payer's auth.diraco.com id for a short-lived banking token (`POST /api/v1/diraco-pay/session`). The first time, the backend creates a plain customer user for that payer and remembers the link; a staff account is never used.
- **Opening an account:** the payer fills in name, date of birth, country and main currency. The customer stays *being checked* until an officer verifies it in the admin banking console (sandbox KYC).
- **Crypto (banking sandbox):** USDC (Ethereum, Solana), BTC (Bitcoin), ETH (Ethereum) held in the Diraco account. Separate from the self-custodial wallet below. Receive addresses are made up for the sandbox; sends are checked for the address format, add a network fee and confirm at once. Exchange prices are sandbox prices.
- **Business:** a payer can open a business account next to their personal one and switch between them. Business customers get paid with payment links and QR codes: the backend posts each payment (minus 1.5% for card, 1% for crypto) to the business account; customers pay on Diraco Diro, the separate checkout site (`{DIRO_URL}/l/{code}`), which reads and pays the link through the service key (`/api/v1/diraco-pay/links/...`). Diro uses the same `DIRACO_PAY_API_KEY`. Sandbox only: no card details are asked for and no crypto moves.
- Without `DIRACO_PAY_API_KEY` the banking pages say banking isn't connected; invoices still work.

## Crypto wallet (self-custodial)

**Dashboard → Wallet** is a real multi-chain wallet: Bitcoin, Ethereum, Polygon, Arbitrum, Base, BNB Chain, Solana and TRON with USDT, USDC, the native coins and any token you add. Payers can also swap coins (Uniswap v3) and earn interest on USDC and USDT (Aave v3). The keys are made and kept encrypted in the payer's browser (Tether's WDK in a Web Worker); nothing about them reaches DIRACO's servers. For now it runs only on test networks and on local test chains; mainnet is locked. Details, what was tested, dependencies and what's still missing: [WALLET.md](WALLET.md).

## AUTHENTIC (companion security & identity app)

The `/authentic` pages showcase **AUTHENTIC** (`nl.verificatie.authenticatie`, `authic.org`), the iOS authenticator, Face ID approval, EU Digital Identity Wallet, and government-only Secure Browser app for the DIRACO ecosystem. Marketing screenshots and design previews are served from `static/authentic/`. Full explanation of how the tool works (passwordless email + passkey sign-in, Keychain-only TOTP codes, `qr`/`app` Secure Enclave approvals with PSD2 dynamic linking, MRZ identity scan, EUDI Wallet, Secure Browser and pre-production requirements): [AUTHENTIC.md](AUTHENTIC.md).

## Integrations (self-hosted, optional)

| Service | What it does here | Switch |
|---|---|---|
| [Hyperswitch](https://github.com/juspay/hyperswitch) (Apache-2.0) | Card payments on payment links go through it (sandbox key and test processor only), with refunds and signed webhooks. A payment is booked only when Hyperswitch reports it succeeded | `Banking__Hyperswitch__*` on the backend |
| [Formance Ledger](https://github.com/formancehq/ledger) v2 (MIT) | A second double-entry ledger: every transaction is copied there and the balances are compared | `Banking__Formance__*`, `docker compose --profile ledger` |

Both run as separate services next to the backend; DIRACO's own ledger stays the book of record. Set-up in [DEPLOYMENT.md](DEPLOYMENT.md), why these and not Mojaloop, TigerBeetle, Fineract or Kill Bill in [docs/integrations/OSS_EVALUATION.md](docs/integrations/OSS_EVALUATION.md).

## Test mode (invoices)

`TEST_MODE` in `src/lib/server/store.ts` is on. Diraco Pay is **not connected to a payment provider yet**: confirming only records a test receipt, no card details are asked for and no money moves. The draft and recent receipts are kept in HttpOnly cookies on the payer's browser; personal details never go into a URL.

To take real payments, the backend must hand the payment to a provider's hosted checkout (so this site never touches card details) and mark the receipt paid from the provider's webhook.

## Run locally

```bash
cp .env.example .env      # fill in the sign-in values; never commit .env
pnpm install
pnpm dev                  # http://localhost:3003
pnpm test
pnpm build && node build  # production server

cd backend && docker compose up --build   # backend: Postgres + API on :5000 (see backend/README.md)
```

The DIRACO sign-in SDK (`@prysel/sso`) is included in `vendor/prysel-sso` (see its `SOURCE.md`), so this repository installs on its own.
