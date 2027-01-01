# Central Payment Orchestration & PCI Security

Implemented in `src/lib/server/finance/paymentOrchestrator.ts` (`GET/POST /api/v1/finance/payments`).

## Country-Aware Payment Routing

| Gateway | Markets | Local Methods | KSA `mada` | Apple Pay | PCI Mode |
| --- | --- | --- | :---: | :---: | --- |
| **Moyasar** (SAMA-licensed) | SA | mada, Visa, MC | Yes | Yes | SAQ-A Tokenized |
| **Tap Payments** | SA, AE | mada, Apple/Google Pay | Yes | Yes | SAQ-A Tokenized |
| **PayTabs** | SA, AE | mada, Visa, MC | Yes | Yes | SAQ-A Tokenized |
| **Amazon Payment Services** | SA, AE | mada, Visa, MC | Yes | Yes | SAQ-A Tokenized |
| **Checkout.com** | SA, AE, EU | mada, Visa, MC | Yes | Yes | SAQ-A Tokenized |
| **Network International** | AE | UAE domestic cards | No | Yes | SAQ-A Tokenized |
| **Stripe** | AE, NL, BE, EU, INTL | iDEAL, Bancontact, Apple Pay | **No** | Yes | SAQ-A Tokenized |
| **Adyen** | NL, BE, EU, AE, INTL | iDEAL, Bancontact, Apple Pay | No | Yes | SAQ-A Tokenized |

> **Key Routing Rule:** Because Stripe UAE does not natively support Saudi Arabia's `mada` debit network, `selectOptimalPaymentGateway()` routes `SA` / `mada` checkouts to SAMA-licensed **Moyasar** (or configured Tap/PayTabs/APS/Checkout.com), while routing `AE` and `EU` (`iDEAL`/`Bancontact`) to **Stripe/Adyen**.

## PCI DSS & Fraud Controls
1. **Zero Raw Card Storage:** `assertNoRawCardData()` rejects any payload carrying `cardNumber`, `pan`, `cvv`, or `cvc` with `400 PCI_RAW_CARD_DATA_PROHIBITED`.
2. **Idempotency Required:** Every payment initiation requires an `Idempotency-Key` (`>= 8` chars) to prevent double charges on network retries.
3. **Velocity Guard:** Blocks >10 payment attempts per customer per 60-second window (`FRAUD_VELOCITY_LIMIT_EXCEEDED`).
4. **Full Lifecycle with GL Posting:** `initiate` → `authorize` → `capture` (posts balanced debit/credit GL journal) → `refund` / `partial_refund` (posts refund GL journal) / `fail` / `cancel`.
