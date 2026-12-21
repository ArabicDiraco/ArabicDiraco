# Diraco Pay: roadmap

Where Diraco Pay stands against the master development prompt, and what comes next. **The platform is not production-ready.** A finished-looking frontend is not a working payment business: the gates in [COMPLIANCE_REQUIREMENTS.md](COMPLIANCE_REQUIREMENTS.md) and [`backend/APPROVAL_REQUIRED.md`](backend/APPROVAL_REQUIRED.md) come first.

## Built (sandbox)

| Area | What exists |
|---|---|
| Accounts and ledger | Personal and business customers, money accounts (AED, EUR, USD, GBP), crypto wallets (USDC, BTC, ETH). A double-entry ledger with append-only postings, holds, database guards and reconciliation. |
| Payment engine | Initiation, idempotency, a transfer state machine (pending approval → processing → completed, failed or returned), second approval, cancellation, reversals through an approval request, statuses and history, reconciliation. |
| Card payments on links | Through self-hosted **Hyperswitch** (test processor), with full refunds, signed webhooks kept once per event, and statuses on every sale. |
| Second ledger | Every transaction copied to self-hosted **Formance**, with the balances compared. |
| Merchant (business) | Payment links and QR codes, a public pay page, sales and totals, refunds, team roles, second approval. |
| Compliance tooling | KYC/KYB cases, screening, monitoring alerts, decisions with notes, the hash-chained audit log. |
| Operations API | Customers, cases, transfers, holds, sandbox funding, postings, reconciliation, ledger mirror, provider events. |

## Next (no outside approval needed)

1. **Merchant API keys and webhooks**, so a business can take payments from its own site: keys with scopes per business (hashed, shown once), DIRACO-signed webhooks to the merchant (the platform already has signed webhook delivery for apps, to be reused), and a page under Business.
2. **Partial refunds** and a refund status timeline. Today refunds are full only.
3. **Admin dashboard in the Pay site**, for staff: cases, transfers, provider events, ledger mirror, reconciliation. Today these are API-only and partly in the main platform's admin console.
4. **Reports**: monthly statements per account and sales exports (CSV, PDF) for businesses.
5. **Hyperswitch hosted card form** (its SDK) on `/l/{code}`, so a payer types their card into Hyperswitch's own form. This is the precondition for live cards.
6. **Alerting**: unmatched provider events, mirror mismatches and reconciliation issues raise an ops case automatically.
7. **Formance v3** once it is stable; re-evaluate.

## Needs the founder's approval and outside partners

| Item | Depends on |
|---|---|
| Real customer funds, safeguarding | The licensing route (partner bank, CBUAE stored-value or retail-payments licence, DIFC/ADGM) |
| Live card acceptance | An acquirer contract, a PCI DSS assessment of the self-hosted switch, the hosted card form, merchant due diligence |
| Card issuing | A scheme-member issuer and a PCI DSS certified issuer-processor |
| Bank transfers (UAEFTS, Aani/IPP, SEPA, SWIFT) | A partner bank's API under contract. Results arrive through signed webhooks into the existing transfer states |
| Crypto custody, sends and receives | A virtual-asset licence or a licensed custody partner, the travel rule, chain analytics |
| Real KYC/KYB and screening | Vendor contracts and data-processing agreements |
| Strong customer authentication | Changes to the protected auth repository |

## Evaluated for later

From [docs/integrations/OSS_EVALUATION.md](docs/integrations/OSS_EVALUATION.md):
- **Mojaloop:** connect as a participant only if DIRACO joins a Mojaloop-based scheme.
- **TigerBeetle:** if volume outgrows PostgreSQL.
- **Apache Fineract:** for loans and savings products.
- **Kill Bill:** for subscription billing.

## Not in this repository on purpose

The prompt mentions Next.js and Tailwind. Diraco Pay stays on **SvelteKit with the Arabic Diraco design system** (`src/app.css`, the same tokens as the main site): it works, and the prompt asks not to replace a design system without reason.
