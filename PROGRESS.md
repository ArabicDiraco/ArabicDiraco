# Progress — Arabic Diraco banking mission

Updated 11 Dec 2026.

## Completed

| Milestone | Evidence |
|---|---|
| Repository inspection and architecture audit | `AUDIT.md` |
| Open-source research (licence, maintenance, fit) of the nine named projects | `THIRD_PARTY_LICENSES.md` |
| UAE regulatory research (engineering notes, not legal advice) | `docs/banking/REGULATORY.md` |
| **R1 banking core (backend)**: customers, members and roles, multi-currency accounts, sub-ledger with holds and compensating transactions, idempotent transfers with state machine, FX, external payments, business dual approval, cards, KYC/KYB/screening/monitoring/SAR cases, reversals via approval, reconciliation, notifications, statements, API, DB guards | Unit 434/434; integration 150/150 in memory and on PostgreSQL 16 (banking 13/13, three consecutive PostgreSQL runs) |
| Documentation set | `docs/banking/*` (10 files), root `AUDIT`, `CHANGELOG`, `THIRD_PARTY_LICENSES`, `APPROVAL_REQUIRED`, `KNOWN_LIMITATIONS` |

## Outstanding issues

- Founder decisions in `APPROVAL_REQUIRED.md` (licensing route, partners, SCA, insurance content in PR #3, compliance values).
- `KNOWN_LIMITATIONS.md` items 5–16.

## Next exact tasks

1. **R1-UI customer web banking** in `apps/web` under `/banking`: overview, accounts, activity, statement download,
   payments (internal, FX with quote countdown, external), approvals inbox, beneficiaries, cards, members,
   notifications; English and Arabic with RTL; light and dark; DESIGN.md style; sandbox banner on every page.
2. **R1-UI operations console** in `apps/web` under `/banking/ops`: summary, customer search and file, case queue with
   decide/escalate, transfers with rail outcome, sandbox funding, reconciliation report.
3. Playwright checks of both, screenshots in `docs/screenshots/banking`.
4. R5 scheduled jobs (quote and hold expiry, nightly reconciliation).
5. R3 sub-ledger → GL daily summary journal.
