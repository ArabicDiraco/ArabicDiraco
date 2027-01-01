# Financial & Payment Regulatory Readiness Assessment

> **Disclaimer:** Telebey does **not** claim financial-institution, payment-service-provider (PSP), or e-money authorization. All card processing relies on licensed third-party payment gateways, and every target market requires formal legal & tax counsel verification prior to live commercial launch.

| Market | Financial / Tax Regulators | Key Financial Obligations | Telebey Technical Controls | Required Licensed Partner / Legal Gate |
| --- | --- | --- | --- | --- |
| **Saudi Arabia (SA)** | SAMA, ZATCA | PSP/mada rules, 15% VAT & ZATCA e-invoicing, stored-value restrictions | Moyasar/Tap/PayTabs `mada` routing, 15% VAT GL separation, closed-loop wallet notice | SAMA-licensed PSP merchant account + ZATCA Phase-2 tax compliance sign-off |
| **UAE (AE)** | CBUAE, FTA | Retail Payment Services & Card Schemes Regulation, 5% VAT, AML/KYC | Stripe/Tap/Checkout/Network Intl routing, 5% VAT GL tracking, velocity limits | CBUAE-licensed PSP + FTA VAT registration verification |
| **Netherlands (NL)** | DNB, AFM, Belastingdienst | PSD2, E-Money Directive (EMD2), 21% BTW, iDEAL | Stripe/Adyen iDEAL routing, 21% VAT tracking, closed-loop balance guard | PSD2-licensed PSP + legal check on prepaid balance exemption |
| **Belgium (BE)** | NBB, FSMA, FPS Finance | PSD2, EMD2, 21% VAT, Bancontact | Stripe/Adyen Bancontact routing, 21% VAT tracking | PSD2-licensed PSP + Belgian tax registration |
| **European Union (EU)** | EBA / National Regulators | PSD2/SCA (3DS2), VAT OSS, GDPR, AMLD | Hosted SAQ-A SCA checkouts, immutable audit journals | Licensed EU acquirer + EU VAT OSS advisor review |
