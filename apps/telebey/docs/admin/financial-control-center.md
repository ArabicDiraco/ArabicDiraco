# Financial Control Center

Integrates Next Level 07's entire financial stack into Super Admin (`overview.financialCenter` + `/api/v1/finance/*`):
- **Payments & Gateways:** 8 regional/global adapters (Moyasar KSA `mada`, Tap, PayTabs, APS, Checkout.com, Network Intl, Stripe, Adyen) — 100% PCI SAQ-A tokenized.
- **Double-Entry Ledger & Trial Balance:** Real-time verification of `SUM(debits) === SUM(credits)` across `AED`, `SAR`, `EUR`, `USD`, `GBP`.
- **Sequential Invoicing & Credit Notes:** Gap-free `INV-YYYY-XXXXXX` / `CN-YYYY-XXXXXX` with regional VAT & FX snapshots.
- **Reconciliation & Approvals:** Displays live discrepancy count with `autoAdjustmentDisabled: true`; sensitive refunds, balance adjustments, and settlements require human approval via `/api/v1/superadmin/governance`.
