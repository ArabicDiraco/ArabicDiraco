# Diraco Pay: compliance requirements

**This is an engineering list, not legal advice, and it is not a statement of compliance.** Diraco Pay does not hold a banking, payment, stored-value or virtual-asset licence. It is not connected to any bank, card scheme, payment scheme or crypto network, and it must not be described as a bank or as holding customer funds. Every point below must be confirmed by UAE counsel and, where relevant, the regulator. Nothing has been filed.

## What the software does today (sandbox)

| Area | In the software | Not in place |
|---|---|---|
| Customer due diligence | KYC (personal) and KYB (business) cases. A customer stays *being checked* until an officer verifies it in the ops console. Sandbox verification provider. | A real identity verification provider (for example UAE PASS or Emirates ID checks, trade-licence registries) and a written CDD/EDD policy. |
| Sanctions and PEP screening | Screening at onboarding and re-screening. A possible match opens a case. Sandbox provider with a fictitious test list. | A real screening service covering UAE local lists, UN, OFAC, EU and UK, with list updates. |
| Transaction monitoring | Alerts for large transfers, velocity, new beneficiaries and high-risk countries. Cases with decisions recorded. | Thresholds set by a compliance officer (today they are engineering defaults), suspicious-transaction reporting (goAML) and an MLRO. |
| Four eyes | Second approval for business payments above a threshold. Reversals need an approved request by a different person. | Policy on who may approve what. |
| Records | Hash-chained audit log, append-only ledger, case history. | A retention schedule per record type, and an erasure process that respects AML retention. |
| Customer funds | **Simulated balances only.** Money enters only through sandbox funding. | Safeguarding: a licensed partner or own licence, a safeguarding account, daily reconciliation against the bank statement. |
| Cards | Tokens and last four digits only; nothing else about a card is stored. | An issuer (scheme member), a PCI DSS certified issuer-processor, and scheme rules. |
| Card acceptance (payment links) | Hyperswitch with a **test processor**; sandbox keys only. | An acquirer contract and a merchant agreement (fees, chargebacks, refunds), merchant due diligence (KYB plus a risk score per business), PCI DSS assessment. |
| Crypto | Wallets, addresses and prices are **simulated**. | A virtual-asset licence (VARA in Dubai, or SCA/CBUAE, or ADGM FSRA depending on location) or a licensed custody partner, the travel rule, and chain analytics. |
| Data protection | Personal data stays in DIRACO's database; events and the ledger copy carry ids, not names. | A lawful-basis register, data-subject request handling, and a cross-border transfer assessment (UAE PDPL, or DIFC/ADGM law if in a free zone). |

## Wallet balances

Following the master prompt: a balance in Diraco Pay **is not redeemable customer money** until regulated custody and safeguarding exist. The site shows a sandbox notice on every page ("No real money or crypto moves"). Sandbox funding exists only in sandbox mode, and the API refuses to start in any other mode.

## Payment networks

Diraco Pay is **not connected** to UAEFTS, Aani/IPP, SEPA, SWIFT, any card scheme or any Mojaloop-based scheme. External transfers go to a sandbox rail that only records them. Access to UAE payment systems goes through a licensed participant and needs an authorised agreement; nothing in the code assumes or simulates such access as real.

## Decisions waiting for the founder

From [`backend/APPROVAL_REQUIRED.md`](backend/APPROVAL_REQUIRED.md):
- the licensing route (partner bank, a CBUAE stored-value or retail-payments licence, or DIFC/ADGM);
- partners for banking, cards, acquiring, KYC, screening, FX and crypto custody;
- strong customer authentication;
- the compliance policy values.

Research: [`backend/docs/banking/REGULATORY.md`](backend/docs/banking/REGULATORY.md).
