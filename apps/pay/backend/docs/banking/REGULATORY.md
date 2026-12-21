# Regulatory research — UAE first, Europe later

**This is engineering research, not legal advice.** Nothing has been filed. Every point must be confirmed by UAE
counsel and, where relevant, by the regulator before any decision. Sources are law-firm summaries and regulator pages
found by web search on 11 Dec 2026; primary texts must be read.

## Position today

Arabic Diraco **does not hold any banking, payment or stored-value licence** and must not be described as a bank.
The product, site and app must say so wherever banking appears. The platform is built so a licensed partner holds
customer money and performs regulated activities, with Arabic Diraco as the technology and customer-experience layer,
until (and unless) Arabic Diraco obtains its own licence.

## UAE onshore — Central Bank of the UAE (CBUAE)

| Framework | What it covers | Relevance |
|---|---|---|
| Federal Decree-Law No. 6 of 2025 (Central Bank law; in force 16 Sep 2025, per law-firm summaries) | Licensed financial activities, including stored value facilities | Defines what needs a CBUAE licence. Doesn't apply inside the financial free zones. |
| Retail Payment Services and Card Schemes Regulation (C 15/2021) | Nine retail payment services; four payment-licence categories; card-scheme licensing | Needed to provide payment accounts, transfers, issuing or acquiring onshore. SVF transactions are outside its scope. Effective date is reported as 6 Jun 2021 (rulebook) or 15 Jul 2021 (press). |
| Stored Value Facilities Regulation (2020) | E-money / wallets holding customer value | A route for wallet-style accounts. Licence categories to be read in the CBUAE rulebook. |
| Banking licence | Deposit taking, lending | Far heavier capital and governance; not a near-term route. |
| Federal Decree-Law No. 10 of 2025 (AML/CFT) and Cabinet Resolution No. 134 of 2025 (executive regulations) | Customer due diligence, beneficial ownership, sanctions, transaction monitoring, suspicious-transaction reporting (goAML to the UAE FIU), record keeping | Applies to fintechs. The platform's cases, screening hooks, monitoring rules and audit trail are designed for it; the policies and the MLRO are not in place. |
| Federal Decree-Law No. 45 of 2021 (PDPL) | Personal data onshore | Consent/lawful basis, data-subject rights, cross-border transfer rules. The UAE Data Office isn't fully operational yet (per summaries). Doesn't apply in free zones with their own data law. |
| CBUAE consumer protection and outsourcing rules | Disclosures, complaints, outsourcing to cloud and partners | To be mapped once the licensing route is chosen. |

## Financial free zones

- **DIFC** (DFSA regulator; DIFC Data Protection Law No. 5 of 2020) and **ADGM** (FSRA regulator; ADGM data
  protection regulations) have their own financial-services and data regimes, modelled largely on GDPR for data.
- Choosing a free zone changes the regulator, the licence categories and the data law. Decide this before the first
  production adapter.

## Card schemes

Issuing cards needs a scheme member as issuer (a bank or licensed institution) and a PCI DSS certified
issuer-processor. Arabic Diraco must not store card numbers or security codes; the platform keeps a token and the last
four digits only.

## Europe (later)

Options: an EU Electronic Money Institution or Payment Institution licence (PSD2/EMD2, moving to PSD3/PSR), or a
partner EMI. GDPR applies. DORA applies to ICT risk at licensed EU financial entities. Not researched in depth yet.

## How the platform supports this

- Replaceable providers: KYC/KYB, screening, FX, payment rail, card issuing (`INTEGRATIONS.md`).
- The platform's regulatory register (E1) can hold each requirement per product and jurisdiction, with a second-person
  review and a launch gate for regulated modules. The banking requirements above should be entered there once counsel
  confirms them.
- Evidence: hash-chained audit trail, append-only transfer history, case decisions with the decider and the reason.
