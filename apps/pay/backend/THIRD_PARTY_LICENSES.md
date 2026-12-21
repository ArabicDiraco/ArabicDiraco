# Third-party projects evaluated for Arabic Diraco banking

Status on 11 Dec 2026, updated 12 Dec 2026 (Hyperswitch and Formance integrated as separate services; see `../docs/integrations/OSS_EVALUATION.md`). "Evaluated" means read about and assessed; **none of these projects is linked into, vendored
into or deployed with the platform today**. The banking module is our own code on the existing .NET platform. The
licences of the libraries the platform actually ships are checked in CI against `tools/licence-policy`
(see `docs/autonomous/OVERNIGHT_PROGRESS.md`, G2).

How this was checked: this session's GitHub access is limited to the Arabic Diraco repositories, so licences,
releases and maintenance were checked through public sources (project sites, ASF release catalog, project forums)
by web search. Before any of these is adopted, the licence file at the exact tag must be read and recorded in the
technology registry (`/api/v1/technology`), which runs the licence policy and the approval flow.

| Project | Licence (as published) | Maintenance (public sources) | Fit for Arabic Diraco | Decision now |
|---|---|---|---|---|
| apache/fineract | Apache-2.0 | Active ASF project. 1.15.0 listed in the ASF release catalog (Jul 2026); 1.14.0 before it (Dec 2025). | Mature core-banking engine (loans, savings, GL), Java/Spring, MySQL/PostgreSQL. Strong candidate behind the core-banking adapter if a partner doesn't provide core banking. | **Not adopted.** Candidate for the `ICoreBankingProvider` adapter (roadmap R4). Would run as a separate service. |
| apache/fineract-consumer-facing | Apache-2.0 (ASF) | Started as a Google Summer of Code project (May 2026); early stage, no release found. | Backend-for-frontend plus a basic consumer UI for Fineract. Too young for a bank-grade dependency. | **Not adopted.** Watch only. |
| openMF/web-app | MPL-2.0 | Active (Mifos X web app, Angular), replaces the deprecated community-app. | Back-office UI for Fineract. MPL-2.0 is file-level copyleft: changes to its files must be published. | **Not adopted.** Our admin/ops UI stays in the platform. Usable unmodified next to Fineract if Fineract is adopted. |
| openMF/mifos-mobile | MPL-2.0 | Listed as active (last activity seen Nov 2025). | Kotlin Multiplatform client for Fineract self-service. | **Not adopted.** Our customer app is the platform's web banking; a native app is roadmap R8. |
| juspay/hyperswitch | Apache-2.0 (LICENSE and NOTICE read at tag `2026.12.11.0`; NOTICE: "Copyright 2022-2023 Juspay Technologies Private Limited") | Active; tagged releases. | Payment orchestration: card acceptance, routing, refunds, webhooks. | **Integrated 12 Dec 2026 as a separate self-hosted service**, unmodified, reached over HTTP; off unless `Banking:Hyperswitch:Enabled`. No Hyperswitch code is in this repository. |
| formancehq/ledger | MIT ("Copyright (c) 2021-present Formance Solutions", read at tag `v2.4.19`) | Active; v2 stable, v3 release candidate. | Double-entry ledger service. | **Integrated 12 Dec 2026 as a separate self-hosted service** (v2.4.19), the second ledger; off unless `Banking:Formance:Enabled`. No Formance code is in this repository. |
| mojaloop (mojaloop, central-ledger, account-lookup-service, ml-api-adapter) | Apache-2.0 (Mojaloop Foundation; read at `main`) | Active. | Hub for an instant-payment scheme between institutions. | **Not adopted.** Only relevant as a participant of a Mojaloop-based scheme. |
| tigerbeetle/tigerbeetle | Apache-2.0 (read at `main`) | Very active. | Financial transactions database with a .NET client. | **Not adopted.** Candidate if volume outgrows PostgreSQL. |
| killbill/killbill | Apache-2.0 (read at `master`) | Active. | Subscription billing. | **Not adopted.** Revisit with merchant pricing. |
| keycloak/keycloak | Apache-2.0 | Very active; 26.x line (26.8.2 listed Nov 2026). Only the latest minor gets fixes. | Identity provider (OIDC, MFA, WebAuthn). The platform already has central auth (protected ArabicDiraco.auth repo). | **Not adopted.** Strong-customer-authentication (step-up, device binding) is roadmap R2; Keycloak is one option and needs the owner's decision because auth is protected. |
| Kong/kong | Apache-2.0 (open-source gateway) | **Caution:** public reports say prebuilt OSS images stopped after 3.9.1 (Mar 2025) and free mode isn't supported from 3.10; Kong hasn't announced an end of life. Treat the OSS edition as uncertain. | API gateway. The platform already does rate limiting, auth and CORS in ASP.NET. | **Not adopted.** If a gateway is needed, compare with alternatives first. |
| temporalio/temporal | MIT (to re-verify at the tag) | Active. | Durable workflow engine; would suit long-running payment and onboarding flows. Adds a cluster to operate. | **Not adopted.** The outbox + state machine covers today's flows; revisit when rails with long callbacks arrive (R5). |
| grafana/grafana | **AGPL-3.0** (since 2021) | Very active. | Dashboards. | **Separate service only, unmodified**, per the master plan's rule (AGPL code is never linked into the closed platform). Needs owner approval before it runs anywhere. |

## Rules applied

- No AGPL, SSPL or BUSL code is linked into the platform. Such software may run only unmodified, as a separate service,
  after the owner approves it (`docs/autonomous/AUTONOMOUS_MASTER_PLAN.md`).
- MPL-2.0 is acceptable for unmodified use; modified MPL files must be published.
- Every adoption goes through the technology registry: licence review → security review → compatibility review →
  proposal → approval (high impact) → integration → testing → monitoring.
- Proprietary services (KYC vendors, screening lists, partner banks, card issuers) are contracts, not code. Signing
  them needs the founder (see `APPROVAL_REQUIRED.md`).
