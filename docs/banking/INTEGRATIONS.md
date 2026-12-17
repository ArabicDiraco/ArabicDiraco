# Banking integrations

All in `src/ArabicDiraco.Application/Banking/BankingProviders.cs`. Only sandbox implementations exist. Real adapters
are added after the founder approves a partner and a contract (`APPROVAL_REQUIRED.md`) and go through the technology
registry.

| Interface | Sandbox behaviour | Production candidates (to be chosen) |
|---|---|---|
| `IKycProvider.VerifyAsync` | Recommends `approved`; `review` if the legal name contains "Review", `rejected` if it contains "Reject". Says "Simulated result". | A UAE-capable KYC/KYB vendor (UAE PASS / Emirates ID checks, trade-licence registries). |
| `IScreeningProvider.ScreenAsync` | Potential match if the name contains "Sanction Test" (a fictitious test list). | A sanctions/PEP/adverse-media screening service covering UAE local lists, UN, OFAC, EU, UK. |
| `IFxRateProvider.GetRateAsync` | AED 3.6725 per USD (the peg), EUR 3.98, GBP 4.65 (illustrative). | Partner bank or liquidity provider rates. |
| `IPaymentRailProvider` | Accepts every payment, keeps its own record for reconciliation; outcome is recorded through the ops endpoint. Picks `uaefts-sandbox` for AE IBANs, `sepa-sandbox` for EUR, else `swift-sandbox`. | Partner bank APIs for UAEFTS/IPP (AANI), SEPA, SWIFT. Results must arrive through signed webhooks. |
| `ICardIssuingProvider` | Makes up a token (`tok_sbx_…`), last four digits and expiry. | A PCI DSS certified issuer-processor with a scheme-member issuer. |

Not yet abstracted (roadmap): core banking (for example Apache Fineract behind an adapter), safeguarding/partner-bank
balance statements for reconciliation, strong customer authentication, notifications by email/SMS/push, document
storage for KYC evidence.

## Self-hosted services (12 Dec 2026)

- **Hyperswitch** processes card payments on payment links and their refunds when `Banking:Hyperswitch:Enabled` (sandbox keys and a test processor only); signed webhooks arrive at `/api/v1/diraco-pay/webhooks/hyperswitch`.
- **Formance Ledger v2** receives a copy of every ledger transaction when `Banking:Formance:Enabled`, compared at `/api/v1/banking/ops/ledger/mirror`.

Details: `../../../docs/integrations/OSS_EVALUATION.md` and `../../../DEPLOYMENT.md`.

## Webhooks (future)

Provider callbacks must be signed and verified, idempotent (provider event id stored and unique), and must only move a
transfer along its state machine. The sandbox `rail-outcome` endpoint stands in for this and is permission-checked
and audited.
