# Implementation register

Statuses (same legend as [docs/diraco3/audit.md](../diraco3/audit.md)):
**Not started** · **In progress** · **Implemented** (code exists, not fully tested) · **Tested** (automated tests and a
local browser run passed) · **Production ready** (hosted, restores verified, monitored, production-tested — nothing is,
yet) · **Blocked** (waits for an owner decision, provider, hosting or legal review).

Last updated: 11 Dec 2026.

## Repositories

| Repository | Role | Branch with newest work | State |
|---|---|---|---|
| `ArabicDiraco/ArabicDiraco` | Monorepo: .NET API, website, portal, admin, SDKs | `claude/intelligent-archimedes-ciivnu` (draft PR #3) | Active |
| `ArabicDiraco/ArabicDiraco.auth` | Identity service auth.diraco.com (Node API + Angular) | `claude/intelligent-archimedes-ciivnu` (draft PR #4) | **Protected**: changes for E3 wait for the owner |
| `ArabicDiraco/ArabicDiraco.kitpack` | Brand kit: logo, logo colours, fonts | `claude/elegant-maxwell-d9740e` (PR #1, new logo) | Read-only for this work |
| `ArabicDiraco/DIRACO-api` | Old copy of the API | `claude/intelligent-archimedes-ciivnu` (PR #1) | Duplicate; owner to archive or sync |

## Platform capabilities

| Area | Status | Where |
|---|---|---|
| Permission engine (roles, field/record rules, temporary roles, delegations, actors) | Tested | `Application/Cms/CmsSecurityServices.cs` |
| Tamper-evident audit trail | Tested | `CmsAudit`, guard triggers in `CmsMigrator` |
| Approvals + execution governance (impact classes, dual authorization) | Tested | `CmsApprovals.cs`, `CmsGovernance.cs` |
| CMS (collections, fields, versions, media, pages, shared menu/footer) | Tested | `Application/Cms`, `apps/admin` |
| Products, domains, portal | Tested | `Application/Products`, `apps/portal` |
| Legal entities, regulatory register, launch gate | Tested | `Application/Legal` |
| General ledger | Tested | `Application/Ledger` |
| Technology registry, SBOM import, licence policy, CI licence gate and secret scanning (G2) | Tested | `Application/Technology`, `tools/supplychain`, admin `/technology`, CI job `supply-chain` |
| Podcast episode pages (lookup by podcast + episode slug, draft visibility) | Tested | `PodcastService.GetEpisodeInPodcastAsync`, website `/podcasts/[slug]/episodes/[episodeSlug]` |
| Event registry (G5): catalogue with versioned JSON Schemas, 9 event types published by identity, products, ledger, approvals, content and technology; one delivery per consumer with retries, dead letters and audited replay; database guard against editing events | Tested | `Application/Events`, admin `/events`, `docs/platform/events.md` |
| Corporate structure (G3): parties, shareholdings with history (≤ 100 %, no circles, group interest), offices with signing authority, resolutions adopted only through someone else's approval and frozen by the database, governance calendar with recurring items, office ends and licence expiries | Tested | `Application/Corporate`, admin `/legal/structure`, `docs/platform/corporate.md` |
| Brokerage in simulation, backend (B1a): 24 instruments with simulated prices, practice accounts with simulated cash (idempotent, capped), market/limit/stop/stop-limit orders with modify and cancel, risk checks (buying power, held shares, 50 % price band, maximum order value and open orders, kill switch, halted instruments, restricted accounts), a simulated broker adapter (fill, partial, reject), a double-entry client ledger for cash and securities kept insert-only and balanced by PostgreSQL, reconciliation against the broker's record, corrections only through someone else's approval, 4 events | Tested (API; screens follow in B1b) | `Application/Brokerage`, API `/api/v1/brokerage`, `docs/brokerage/architecture.md` |
| Brokerage admin pages (B1b): overview with the trading switch, accounts with status changes, orders with steps, fills and staff cancel, instruments (add, edit, set price, halt, move prices), reconciliation with correction requests through approvals, settings (limits, fees with worked examples); SDK `client.brokerage`; permission check `GET /brokerage/admin/access` | Tested (browser: desktop and phone, correction approved by a second person) | `apps/admin/app/pages/brokerage`, `packages/arabicdiraco-sdk-typescript/src/brokerage.ts` |
| Brokerage market screens on the website (B1b): `/invest` practice market (ticker, rising and falling today, search, sectors, list) and `/invest/{symbol}` (candlestick and line chart with volume, 1M–1Y, key figures, about), white per `DESIGN.md`, every price marked as simulated | Tested (browser: desktop, tablet, phone) | `apps/web/src/routes/invest`, `apps/web/src/lib/components/invest/CandleChart.svelte` |
| Website sign-in reaching the API (B1c): `POST /api/v1/auth/central/exchange` redeems the website's one-time auth.diraco.com code and links the person to one API user (new customer without a password, or an existing customer only with a verified email; staff never); API tokens sealed server-side in the website session, refreshed once per token, revoked at sign-out | Tested (integration in memory and PostgreSQL; browser with a local stand-in for auth.diraco.com) | `Application/Identity/CentralSignIn.cs`, `apps/web/src/lib/server/apiSession.ts`, `docs/central-authentication.md` |
| Brokerage account screens on the website (B1c): `/invest/account` (open account, practice money in and out, holdings, open orders with cancel, recent orders, activity) and the order ticket on `/invest/{symbol}` (buy/sell, market/limit/stop/stop limit, shares or dollars, review then place, repeat-safe) | Tested (browser: desktop and phone; staff and unverified-email cases) | `apps/web/src/routes/invest/account`, `apps/web/src/lib/components/invest/OrderTicket.svelte` |
| Website notifications against the API: paged list, `unread-count`, mark one or all as read (routes as in `docs/API_REFERENCE.md` §17; the SDK reads list and count together and names the kinds); the page follows the data after "mark as read" | Tested (integration in memory and PostgreSQL; SDK unit test; browser) | `Api/Controllers/v1/SocialControllers.cs`, `packages/arabicdiraco-sdk-typescript/src/client.ts`, `apps/web/src/routes/notifications` |
| Corporate structure part 2 (G3b): intercompany agreements and transactions, consolidated reporting, corporate documents, holding/subsidiary workspace switch | Not started | |
| Risk register (G4) | Not started | |
| Identity link, memberships (E3) | Identity link for the website: Tested (B1c). Product memberships and other apps: **Blocked** | auth repo approval |
| Billing, payments, KYC, notifications, documents (E4–E8) | **Blocked** | providers, legal review |
| Treasury bank feeds (G9) | **Blocked** | bank provider, legal review |
| AI model gateway and agents (G11) | **Blocked** for live calls | AI provider key |
| Hosting, backups with restore tests, monitoring stack (G14) | **Blocked** | hosting choice |

Per-phase detail stays in the phase documents: `docs/cms/progress.md`, `docs/products/progress.md`,
`docs/enterprise/progress.md`, `docs/platform/implementation-log.md`.

## Open-source register

Evaluations so far are in `docs/platform/research.md`, `docs/enterprise/architecture.md` and
`docs/diraco3/audit.md` §5. From G2 on, the decisions are also stored in the Technology Registry in the admin, and the
dependencies actually shipped are listed by the SBOM that CI produces.

| Tool added in G2 | Licence | Version | Where it runs | Why |
|---|---|---|---|---|
| gitleaks | MIT | 8.30.0 (checksum pinned) | CI only | Secret scanning of the whole git history. Chosen over TruffleHog (AGPL-3.0) so no copyleft tool is needed |
| CycloneDX for .NET | Apache-2.0 | 6.3.2 | CI only | SBOM of the API's NuGet packages |
| `tools/supplychain` (own, Python standard library) | — | — | CI and locally | SBOM of the pnpm workspace, merge, licence check against the same policy file as the API |
| pytest | MIT | 9.1.1 | CI only | Tests for `tools/supplychain` |

| Package added in G5 | Licence | Version | Where it runs | Why |
|---|---|---|---|---|
| NJsonSchema | MIT | 11.6.2 | API (Application) | Validates event data against the catalogue's JSON Schemas (draft-07). Chosen over JsonSchema.Net 9.x, whose "Open Source Maintenance Fee" EULA is not an open-source licence and would need owner approval, and Corvus.Json.Validator, which compiles code with Roslyn at run time |
| Newtonsoft.Json | MIT | 13.0.3 | API (dependency of NJsonSchema) | — |
| Namotion.Reflection | MIT | 3.5.0 | API (dependency of NJsonSchema) | — |

The CI SBOM of the current branch has 728 components (50 NuGet, 678 npm): all allowed by the policy, one through a
recorded exception (BCrypt.Net-Next declares "Unknown - See URL"; its licence is MIT).
