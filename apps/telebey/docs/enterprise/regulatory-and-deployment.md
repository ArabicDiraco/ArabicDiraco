# Global Regulatory Gap Analysis & Controlled Deployment Plan

## 1. Market-by-Market Regulatory & Telecom Authorization Matrix

**Important Legal Notice:** One telecom reseller agreement or software platform does **not** automatically grant telecom licensing across countries. Qualified local legal & regulatory counsel must review and sign off on each market prior to commercial launch.

| Target Market | Data Protection Framework | Telecom / Financial Regulatory Considerations Requiring Legal Counsel Review |
|---|---|---|
| **Saudi Arabia (`SA`, `gcc-sa`)** | **Saudi PDPL** (SDAIA) — cross-border transfer rules & local residency considerations | **CST** (Communications, Space & Technology Commission) MVNO/reseller authorization & SIM/eSIM KYC (`Absher`/`Nafath`) requirements for local numbers; **SAMA** licensing rules for `mada` & any stored-value wallet balances; **ZATCA** Phase 2 e-invoicing (`15%` VAT). |
| **United Arab Emirates (`AE`, `gcc-ae`)** | **UAE PDPL** (Federal Decree-Law No. 45/2021) | **TDRA** telecom reseller/eSIM compliance & du/Etisalat wholesale approvals (including real-device verification before promising custom SPN `TELEBEY`); **CBUAE** Stored Value Facilities regulation (keep prepaid balances closed-loop non-e-money unless licensed); **FTA** `5%` VAT. |
| **Netherlands (`NL`, `eu-central`)** | **EU GDPR** + Dutch UAVG (Autoriteit Persoonsgegevens) | **ACM** telecom registration/numbering rules if offering local Dutch MSISDNs; EU Roaming Regulation compliance; `21%` BTW. |
| **Belgium (`BE`, `eu-central`)** | **EU GDPR** (GBA/APD) | **BIPT** telecom operator notification & mandatory prepaid SIM identification law for local Belgian SIMs; `21%` VAT. |
| **European Union (`EU`, `eu-central`)** | **EU GDPR**, ePrivacy Directive, NIS2 | EU Electronic Communications Code (EECC) notifications per member state for local voice/SMS; PSD2 / E-Money Directive assessment before offering cash-equivalent wallets. |

## 2. Controlled Staged Deployment & Rollback Plan

1. **Pre-Deploy Verification:** Run `pnpm -C apps/telebey check && pnpm -C apps/telebey build` and all 15 automated test suites (`tests/next-level-12.test.mjs` through `tests/plans.test.mjs`).
2. **Encrypted Backup Snapshot:** Take and verify an encrypted backup before applying database changes.
3. **Additive Migration Only:** Apply `infra/migrations/postgres/002_enterprise_whitelabel_rls.sql` (strictly additive `CREATE TABLE IF NOT EXISTS` + RLS policies; zero destructive drops).
4. **Staged Rollout:** Deploy behind feature flags to Staging → onboard internal pilot tenant → verify cross-tenant isolation tests, DNS verification, and double-entry trial balance → promote to Production only after explicit human approval.
5. **Rollback:** Because all schema additions are additive in the isolated `enterprise` schema, application rollback to the previous container image is instantaneous with zero data loss to existing Telebey retail customers.
