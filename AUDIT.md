# Arabic Diraco — architecture audit for the banking mission (11 Dec 2026)

Scope: the monorepo on branch `claude/diraco-identity-correction-96482o`, based on `claude/intelligent-archimedes-ciivnu`
(open PR #3).

## What exists

- **.NET 9 modular monolith** (`src/ArabicDiraco.*`): content platform (news, podcasts, radio, books), a CMS with a module
  registry, one permission engine (resources × actions, roles, temporary roles, delegation, "requires approval"
  rules), an approval engine with impact classes and multi-approver policies, a hash-chained audit log guarded by
  PostgreSQL triggers, a transactional outbox with a versioned event catalogue (strict JSON schemas), versioned
  migrations, products and domains, legal entities and a regulatory register with a launch gate (E1), a double-entry
  general ledger per legal entity (E2), a technology registry with licence policy and SBOM import (G2).
- **Frontends**: SvelteKit `apps/web` (house style in `DESIGN.md`), `apps/diraco` (corporate site), `apps/portal`
  (multi-product host), Nuxt `apps/admin`.
- **CI**: build, tests (in-memory and PostgreSQL), gitleaks, SBOM, licence check.
- **Tests before this mission**: unit 422, integration 137 (counts on the base branch).

## Findings relevant to banking

| # | Finding | Consequence |
|---|---|---|
| A1 | No customer-facing money model existed: the GL is for the group's own books (periods, drafts, posting approval). | Built a separate customer sub-ledger (D2) instead of overloading the GL. |
| A2 | The platform's audit, approvals, permissions and outbox are production-grade and database-guarded. | Reused them (D1). |
| A3 | No retry execution strategy on the EF provider; explicit transactions are safe. | Banking uses explicit transactions with row locks (D4). |
| A4 | `FinancialTransaction` (Step 6 creator monetisation) is a separate, older ledger for creator payouts. | Left untouched; not a banking ledger. Listed in `KNOWN_LIMITATIONS.md` as a future consolidation question. |
| A5 | PR #3 contains insurance product content (DIRACO Insurance at insure.diraco.com, insurance block templates). | Not changed. Founder question still open (`APPROVAL_REQUIRED.md`). |
| A6 | `docs/architecture.md` and `docs/security.md` exist; the brief's `docs/ARCHITECTURE.md` would collide on case-insensitive systems. | Banking docs in `docs/banking/` (D7). |
| A7 | Leftover `src/W1.*` folders with only `bin/` remain from the rename. | Harmless; listed for clean-up. |
| A8 | `packages/prysel-sso` must be built before `svelte-check` passes in apps that use it. | Documented; no change. |

## Open-source research

See `THIRD_PARTY_LICENSES.md`. Nothing was adopted in this milestone; Grafana is AGPL and can only ever run as a
separate unmodified service; Kong's open-source distribution is uncertain since 3.10.
