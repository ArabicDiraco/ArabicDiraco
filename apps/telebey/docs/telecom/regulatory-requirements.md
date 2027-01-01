# Multi-Country Telecom Regulatory Readiness

> **Compliance Notice:** Technical controls support regulatory workflows, but Telebey does **not** claim regulatory authorization in any jurisdiction until formal legal counsel and national regulator approvals are secured.

| Priority Market | Regulator | Key Telecom & Data Obligations | Telebey Technical Readiness | Required Legal Gate Before Local MNO/Number Launch |
| --- | --- | --- | --- | --- |
| **1. Saudi Arabia (SA)** | CST | MVNO/IoT/Resale authorization, SIM/number KYC (Absher/Nafath for local MSISDNs), Saudi PDPL, ZATCA 15% VAT | Configurable `SA` market (SAR, 15% VAT, AR/EN), MNO registry (STC/Mobily/Zain), PII masking | CST legal classification for travel eSIM vs local MVNO & ZATCA Phase-2 verification |
| **2. United Arab Emirates (AE)** | TDRA | Telecom licensing, SIM registration KYC, UAE Federal PDPL, 5% VAT | Configurable `AE` market (AED, 5% VAT), du/Etisalat registry, Dubai SPN gate (`verified: false`) | TDRA compliance review + real Dubai eSIM SPN test on du & Etisalat (iPhone + Android) |
| **3. Netherlands (NL)** | ACM | Telecom notification, EU GDPR, 21% BTW, roaming transparency | Configurable `NL` market (EUR, 21% VAT, NL/EN), KPN/Vodafone registry | ACM registration check & GDPR DPA sign-off |
| **4. Belgium (BE)** | BIPT | Prepaid SIM mandatory ID decree (local numbers), EU GDPR, 21% VAT | Configurable `BE` market (EUR, 21% VAT, NL/FR/EN), `kycRequiredForLocalNumbers: true` | BIPT KYC flow verification for local Belgian numbers |
| **5. European Union (EU)** | BEREC / NRAs | EU Open Internet, EU Roaming Regulation, GDPR, VAT OSS | Configurable `EU` regional market & wholesale roaming zones | EU VAT OSS registration & consumer contract notices |
