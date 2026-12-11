# Progress — Arabic Diraco banking mission

Updated 11 Dec 2026.

## Completed

| Milestone | Evidence |
|---|---|
| Repository inspection and architecture audit | `AUDIT.md` |
| Open-source research (licence, maintenance, fit) of the nine named projects | `THIRD_PARTY_LICENSES.md` |
| UAE regulatory research (engineering notes, not legal advice) | `docs/banking/REGULATORY.md` |
| **R1 banking core (backend)**: customers, members and roles, multi-currency accounts, sub-ledger with holds and compensating transactions, idempotent transfers with state machine, FX, external payments, business dual approval, cards, KYC/KYB/screening/monitoring/SAR cases, reversals via approval, reconciliation, notifications, statements, API, DB guards | Unit 434/434; integration 150/150 in memory and on PostgreSQL 16 (banking 13/13, three consecutive PostgreSQL runs) |
| **R1-UI web banking** (`apps/banking`) **and operations console** (admin `/banking`, D10): sign-in, profiles and registration, overview, accounts and statements with CSV, activity, internal/FX/external payments, transfer detail with approve/reject/cancel, beneficiaries, cards (freeze, limits, simulated payment), team and dual-approval rule, notifications, profile; in the admin: summary, customers, KYC/screening/monitoring cases, transfers with sandbox rail outcome and reversal requests (approved by a second person), sandbox funding, reconciliation, system accounts and postings. English/Arabic (RTL), light/dark, sandbox banner on every page | svelte-check 0 errors; vitest 13/13; admin vitest 9/9; Playwright end-to-end 36/36 (web banking and admin) against the API on PostgreSQL 16; screenshots `docs/screenshots/banking` |
| Documentation set | `docs/banking/*` (10 files), root `AUDIT`, `CHANGELOG`, `THIRD_PARTY_LICENSES`, `APPROVAL_REQUIRED`, `KNOWN_LIMITATIONS` |

## Outstanding issues

- Founder decisions in `APPROVAL_REQUIRED.md` (licensing route, partners, SCA, insurance content in PR #3, compliance values).
- `KNOWN_LIMITATIONS.md` items 5–16.

## Next exact tasks

1. R5 scheduled jobs (quote and hold expiry, nightly reconciliation).
2. R3 sub-ledger → GL daily summary journal.
3. Strong customer authentication (MFA, step-up for payments): needs the founder's choice of method (`APPROVAL_REQUIRED.md`).
4. Card-hold list with capture/release in the admin console (today: API only; there is no endpoint that lists holds).
