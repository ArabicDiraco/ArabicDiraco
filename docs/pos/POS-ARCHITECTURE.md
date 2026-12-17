# Arabic Diraco POS — research and architecture (phase 1)

Status: design, plus a sandbox backend (phase 2). **No live card acceptance exists or can be switched on** without:

- a signed contract with a certified UAE acquirer or payment facilitator;
- Apple's Tap to Pay on iPhone entitlement;
- the provider's certified SoftPOS/terminal SDK;
- the founder's approval.

## 1. What already exists in Diraco

| Repo | Relevant today |
|---|---|
| DiracoPay backend (ASP.NET Core 9, PostgreSQL, Redis) | Business customers, the double-entry customer sub-ledger, payment links and QR codes, hosted checkout (Mollie/Stripe test), Hyperswitch, signed provider webhooks, approvals, audit, roles. **The POS backend is built here.** |
| DiracoPay web (SvelteKit) | The merchant dashboard (`/dashboard`, `/sales`). The POS dashboard goes here, not a new Next.js app: the "preserve existing architecture" rule wins over the React/Next suggestion. |
| Diro iOS (UIKit, DiracoKit) | Customer banking app. The merchant "Diraco Tap" screens go here as a merchant mode, in the existing house style. |
| Android | **No Android app exists.** One must be built (Kotlin, native), because the certified SoftPOS SDKs are native Android libraries. |

Nothing POS-like existed before this work.

## 2. Open-source review

| Repo | Licence | What it is | Quality / security | Can we reuse code? |
|---|---|---|---|---|
| Posnic/Mobile-App | **AGPL-3.0** | React Native (Expo) till for the Posnic server: selling, barcode, cash, receipts, stock, offline drafts | Mature, tested (Playwright), real screenshots | **No.** AGPL would force our whole app open. Ideas only (offline drafts, duplicate-barcode review, stock review before confirming). |
| SaleFlex/SaleFlex.mPOS | **AGPL-3.0** | Kotlin/Compose Android POS | **The repository contains only a README and a licence: no code.** | Nothing to reuse. |
| engindearing-projects/dearpos | **Apache-2.0** | Next.js admin + Expo terminal + Prisma/Postgres; Stripe Terminal for cards | Early (v0.1 unchecked), clean model: Item → Variant → ModifierGroup → Modifier, Decimal money, local-first queue | **Allowed** with attribution. Model ideas reused (no code copied). I found no Stripe source confirming Stripe Terminal or Tap to Pay in the UAE: verify with Stripe before considering its card path. |
| rons-space/Kaup | **GPL-3.0** | Offline-first Kotlin Android POS (Room) | Alpha; their own README says database encryption isn't done | **No** code in a proprietary app. Architecture ideas only (offline-first, pluggable sync). |
| paynl/POS.SDK | **No open licence** (proprietary binary SDK, `.binaryTarget` download) | PAY.NL SoftPOS SDK: iOS 18+, Android SoftPOS, Sunmi, PAX, React Native | Commercial, needs a PAY.NL contract and licence key | Usable only under a PAY.NL contract. **PAY.NL is Dutch/EU; not a UAE acquirer.** Shows the right shape: app ↔ certified SDK ↔ acquirer. |
| MultiSafepay/pos-android-integration | **No licence** (all rights reserved) | Docs + sample for App-to-App (Android Intents) with MultiSafepay's Pay App: SmartPOS (Sunmi kernel) or SoftPOS | ⚠️ **The repo publishes OpenSSH private keys** (`msp`, `gitmsp`). Never use them; worth reporting to MultiSafepay. | No (no licence; EU provider). The App-to-App pattern (our POS calls the provider's certified payment app) is a good model for terminals. |

**Conclusion:** there is no reusable card-acceptance code, and none should be reused. Card acceptance must come from a certified provider's SDK or payment app. Our own code covers the POS around it: catalogue, cart, VAT, shifts, cash, refunds, reports and settlement.

## 3. UAE acceptance options (to verify commercially before enabling)

| Channel | How it works | UAE providers found | Needs |
|---|---|---|---|
| Tap to Pay on iPhone | Apple ProximityReader inside the PSP's SDK; iPhone XS+ | Apple's UAE launch partners (Dec 2024): **Adyen, Magnati, Network International** | Apple entitlement for our app + a PSP contract + their iOS SDK |
| Android SoftPOS (MPoC/CPoC) | Certified SDK uses the phone's NFC; device attestation (Play Integrity) | **Geidea** (UAE SoftPOS, CBUAE-licensed), Network International, Magnati; SDK vendors (Softpay, Yazara, MineSec) still need a UAE acquirer | PSP contract + certified SDK; never our own kernel |
| Android POS terminals (Sunmi, PAX) | Device kernel; App-to-App or SDK | Acquirer-supplied terminals | Acquirer contract, terminal provisioning |
| Physical card readers | Bluetooth reader paired by the PSP SDK | Adyen, Network International | Same |
| QR / payment links / online | Existing Diraco payment links and hosted checkout | Already built (test mode) | UAE acquirer for live cards |
| Apple Pay / Google Pay | Tapped like a card on the above; online through the PSP | Same PSPs | Included with the PSP |
| Cash | Recorded in the cash register | n/a | Nothing |

Adyen is the strongest first candidate: it is a UAE Tap to Pay launch partner, has public test accounts and covers iOS, Android, terminals and online. Network International and Magnati are the local alternatives.

## 4. Architecture

```
iOS (Diro, merchant mode) ─┐      provider SDK (certified) ── acquirer
Android app (new, Kotlin) ─┼─► DiracoPay API /api/v1/pos ──► IPosPaymentProvider (adapter per PSP)
Web dashboard (SvelteKit) ─┘          │                              ▲ signed webhooks
                                      ▼                              │
                     POS records (orders, payments, refunds, settlements) ──► customer sub-ledger (only at settlement)
```

- **Adapters** (`IPosPaymentProvider`), one per PSP, each with its own mode (`test` / `live`):
  - create a payment session for the SDK;
  - read the status;
  - refund;
  - verify webhooks.
  - Live is refused unless the provider is approved in configuration *and* banking runs in a live mode, which doesn't exist yet.
- **The server never decides that a card was approved.** Only a provider result does, verified by signature. In the sandbox, a test acquirer (`sandbox`) signs its events with a test key. Every payment, receipt and report it touches says **TEST — no money moved**.
- **Authorization ≠ settlement.** A captured payment changes nothing in the ledger. Money reaches the merchant's Diraco Business account only when the provider's settlement report arrives. That report posts gross − fees from the settlement account to the merchant's account.
- **Cash** stays in the cash register (shift), not the bank account.

## 5. Security and compliance

- **PCI DSS scope:** the backend never sees a card number, expiry or CVV. Only the provider's token, brand, last 4 digits and auth code are stored. With a certified SDK (SoftPOS/Tap to Pay) the target is SAQ-A-like scope for Diraco; to be confirmed by a QSA.
- **EMV:** no own kernel, ever. Only certified SDKs or terminals.
- **Devices:**
  - registered per location;
  - integrity (App Attest / Play Integrity) must be verified before a device can take live card payments;
  - in the sandbox, devices are marked unverified.
- **Webhooks:** HMAC-signed, with a timestamp tolerance; each event id is accepted once.
- **Refunds:** a manager's or supervisor's PIN; refunds never exceed what was paid.
- **Staff PINs:** stored as PBKDF2 hashes, locked after 5 wrong tries.
- **Roles:**
  - customer member roles: owner/admin manage the set-up;
  - staff roles: cashier, supervisor, manager.
- **Audit:** POS events are append-only (PostgreSQL triggers), and every change is audited.

## 6. Phases

| Phase | Content | Status |
|---|---|---|
| 1 | Research, licences, providers, architecture | this document |
| 2 | Backend POS core, sandbox test acquirer, settlement and reconciliation | built (sandbox) |
| 3 | iOS merchant mode "Diraco Tap" (UI + adapter protocol; the PSP SDK is plugged in after the contract) | next |
| 4 | Web dashboard in the Pay app: catalogue, staff, reports, settlements | next |
| 5 | Android app (Kotlin) with the PSP's SoftPOS SDK | needs PSP choice |
| 6 | First live PSP adapter (Adyen / Network International / Magnati / Geidea) | needs contract + approval |

## 7. Phase 2 — what the backend does now (sandbox)

Code: `Application/Banking/PosModel.cs`, `PosService.cs` (setup, shifts, drawer), `PosService.Sales.cs` (sales, provider
events, payouts, reports), `Api/Controllers/v1/PosControllers.cs`. Migration `20261214_02_pos_core`.

**Endpoints** (signed-in member of an approved business; owners/admins set up, initiators sell, everyone reads reports):
`/api/v1/banking/customers/{ref}/pos/` + `providers`, `locations`, `staff`, `devices`, `products`, `stock`, `shoppers`,
`shifts` (`/{id}/close`, `/{id}/cash`), `orders` (`/{id}/payments`, `/{id}/payments/{p}/cancel`, `/{id}/refunds`,
`/{id}/void`, `/{id}/receipt`), `reports/daily`, `settlements`, `reconciliation`.
Provider results: `POST /api/v1/pos/providers/{provider}/events` with `Diro-Signature: t=…,v1=…` (HMAC-SHA256, 5 min).

**Money rules enforced in code and tests**

- A card payment is `pending` until the provider's *signed* `payment.captured` (amount must match, last four digits
  required). Forged or unsigned events get 401 and change nothing. Diraco never approves a card.
- `captured` is not `settled`: the business account is credited only on `settlement.paid`, with
  net = gross − provider fees − deducted refunds, posted from the settlement account (`pos_settlement`). A payout id is
  booked once; each payment and refund can be in one payout only (unique indexes).
- Refunds always need a supervisor or manager PIN (a manager from 1,000 AED, `Pos:ManagerRefundFromMinor`); never more
  than what is left on the payment (pending card refunds reserve their amount). Card refunds finish on the provider's
  `refund.succeeded` / `refund.failed`. Cash refunds come out of an open shift's drawer.
- Discounts above 10% (`Pos:DiscountApprovalAbovePercent`) need a supervisor unless the cashier is one.
- Staff PINs: PBKDF2-SHA256 100k with salt; 5 wrong PINs lock for 15 minutes (counted even though the request fails).
- VAT: UAE shelf prices include VAT (5% standard, zero, exempt); computed by the server, lines always add up.
- Stock leaves only when an order is paid; returned items come back. Stock, cash movements, payout lines and the POS
  audit trail are append-only (EF guard and PostgreSQL triggers).
- Every response and receipt says `test` / "TEST RECEIPT — NOT A REAL PAYMENT" for sandbox payments. The only provider is
  the sandbox test acquirer; it is off unless `Pos:SandboxWebhookSecret` is set (environment only, never committed).
  A live provider must also see a device with `Integrity = verified`.

**Not yet:** QR / payment-link checkout at the till (use existing payment links), tax invoices (needs the business TRN),
multi-currency, real PSP adapters, device attestation (App Attest / Play Integrity) feeding `Integrity`.

**Configuration** (`Pos` section): `SandboxWebhookSecret`, `ManagerRefundFromMinor` (fils), `DiscountApprovalAbovePercent`.

**Tests:** `IntegrationTests/PosIntegrationTests.cs` (7, in-memory and PostgreSQL), `UnitTests/PosRulesTests.cs`.

## Sources

- Apple, Tap to Pay on iPhone in the UAE: https://apple.com/ae/newsroom/2024/12/apple-launches-tap-to-pay-on-iphone-in-the-uae
- Magnati Tap to Pay on iPhone: https://www.zawya.com/en/press-release/companies-news/magnati-simplifies-contactless-payments-with-the-launch-of-tap-to-pay-on-iphone-vhe1oiyf
- Apple, Tap to Pay countries and regions: https://developer.apple.com/tap-to-pay/regions/
- Stripe Terminal availability (UAE not confirmed): https://support.stripe.com/questions/global-availability-for-stripe-terminal
- Geidea SoftPOS UAE: https://www.geidea.net/uae/en/solutions/payments/softpos
- Mastercard Tap on Phone guide: https://www.mastercard.com/content/dam/public/mastercardcom/na/global-site/documents/tap-on-phone-implementation-guide-jan2022.pdf
