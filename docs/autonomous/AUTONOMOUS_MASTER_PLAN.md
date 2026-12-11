# DIRACO autonomous engineering — master plan

Started 10 Dec 2026 from the "DIRACO 3.1 overnight mission" brief. This file says **how** the autonomous work is
chosen and run. What is built is in [IMPLEMENTATION_REGISTER.md](IMPLEMENTATION_REGISTER.md); what happened per cycle
is in [OVERNIGHT_PROGRESS.md](OVERNIGHT_PROGRESS.md).

The detailed requirement mapping stays where it was made, and is not copied here:

- [docs/diraco3/audit.md](../diraco3/audit.md) — DIRACO 3.0 and the open-source brief against what exists, technology
  evaluation, roadmap G1–G14.
- [docs/enterprise/gap-analysis.md](../enterprise/gap-analysis.md) — Enterprise 2.0 (E0–E13).
- [docs/products/architecture.md](../products/architecture.md) — multi-domain products (phases 1–10).
- [docs/platform/research.md](../platform/research.md) — AI operating system brief and earlier open-source research.
- [docs/cms/gap-analysis.md](../cms/gap-analysis.md) — CMS brief.

## Ground rules (from the briefs, binding)

- Development is free; **production is not**. No deploys, no production data, no destructive production operations,
  no spending, no third-party data sharing, no licence commitments without the owner.
- The **auth repository** (`ArabicDiraco.auth`) is protected: changes for central identity (E3) wait for the owner.
- One permission engine, one audit trail, one approval/governance engine. AI and automation never approve.
- Open source: check licence, maintenance, advisories and fit **before** adding it. AGPL, SSPL, BUSL and "enterprise"
  folders are never linked into the closed platform; they may only run unmodified as separate services after owner
  approval.
- Nothing is called *production ready* without hosting, verified restores, monitoring and production tests. Statuses
  follow the register's legend.
- Website style follows `DESIGN.md`; the brand kit is for logo, logo colours and fonts only.

## How the next task is chosen

Each cycle: discover → plan → implement → test → document → commit and push → choose the next task.

Priority order (from the brief): 1 security and infrastructure, 2 data integrity, 3 architecture, 4 core business,
5 enterprise modules, 6 AI infrastructure, 7 admin experience, 8 user experience, 9 performance, 10 tests.
Within that order a task is only picked when it needs **no owner decision, provider key, hosting or legal review**.
Blocked items are written down in the register and skipped.

## Queue for this run (re-ordered as work finishes)

| # | Task | Why now | Needs from owner |
|---|---|---|---|
| ✓ | ~~G2 Technology Registry + SBOM + licence check + secret scanning~~ — Tested 11 Dec 2026 | | |
| 2 | **Platform QA sweep**: every admin and website route on desktop, tablet, phone; page errors, dead buttons, sideways scrolling, empty states | Brief §5; finds broken things before new modules pile on | — |
| 3 | **G5 Event registry** on the outbox: versioned schemas, dead-letter view, replay | Reliability of every later module | — |
| 4 | **G3 Corporate structure**: holding hierarchy, ownership, directors, board resolutions through approvals | Core business, unblocked | — |
| 5 | **G4 Enterprise risk register** | Depends on G3 | — |
| 6 | **Python analytics service** (ledger anomaly checks, labelled forecasts for G9/G10) | Brief asks for Python where it fits analytics | — |
| — | E3 identity link, product memberships | | Auth repo approval |
| — | E4–E8 providers (payments, KYC, email/SMS, e-signature, bank) | | Provider choices, legal review |
| — | G14 hosting, backups, monitoring stack | | Hosting choice |

## Continuation

If a run stops, the last section of [OVERNIGHT_PROGRESS.md](OVERNIGHT_PROGRESS.md) holds the checkpoint: branch,
last commit, what is half done, and the commands to resume.
