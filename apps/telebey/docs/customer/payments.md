# Customer Payments, Local Methods & PCI SAQ-A Security

Telebey's customer payment flow connects directly to the Financial Infrastructure (`src/lib/server/finance/paymentOrchestrator.ts`, `/api/v1/finance/payments`, `/api/v1/billing`, `/api/v1/finance/invoices`).

## 1. Regional & Local Payment Support

- **Saudi Arabia (`SA`, `SAR`):** Routes `mada` and regional card flows through SAMA-licensed gateways (Moyasar, Tap Payments, PayTabs, Amazon Payment Services).
- **UAE (`AE`, `AED`) & Global (`EUR`, `USD`, `GBP`):** Stripe, Checkout.com, Adyen, Network International, and tokenized Apple Pay / Google Pay methods where commercially enabled.

## 2. PCI DSS SAQ-A & Transparency Guarantees

- **Zero Raw Card Storage:** Raw PAN or CVV fields sent to Telebey APIs are rejected immediately with HTTP `400`. Only provider-issued payment method tokens are stored.
- **Transparent Totals:** Pricing includes itemized subtotal, country VAT rate, currency, and final total before checkout confirmation.
- **History, Invoices & Refund Status:** `GET /api/v1/customer/superapp` surfaces only the authenticated customer's own orders, tokenized payment intents, sequential invoices (`INV-...` / `CN-...`), and refund amounts.
