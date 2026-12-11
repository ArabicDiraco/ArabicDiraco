# Overnight progress

One entry per cycle, newest last. Each entry: what was done, test evidence, commit, next task.

## Cycle 0 — 10 Dec 2026: inventory and plan

- Checked all four repositories and their open PRs; the monorepo branch `claude/intelligent-archimedes-ciivnu` holds
  the newest work, so the run continues there.
- Read the DIRACO 3.0 audit and roadmap. G2 (technology registry, SBOM, licence check, secret scanning) is next and
  needs nothing from the owner.
- Wrote this folder: master plan, implementation register, architecture discoveries, known issues.
- Next: G2.

## Cycle 1 — 10 Dec 2026: G2 backend (commit a3734ddd)

- Technology registry in the API: projects with licence, method of use, repository health, integration lifecycle
  (research → licence/security/compatibility review → technical proposal → approval → integration → testing →
  monitoring). One licence policy file (7 classes, 75 licences) decides per licence and use: allowed, review, owner
  must accept, or not allowed. Approval for integration (high impact) and licence acceptance (critical, two people)
  go through the existing approval engine; nobody approves their own request.
- GitHub inspection reads only public metadata (licence, last push, latest release, advisories), through a typed
  HTTP client with a time limit, a size limit and an optional read-only token from the environment.
- SBOM import (CycloneDX 1.4–1.7 JSON, at most 15 MB): every component checked against the policy.
- Decisions, SBOMs and their components are append-only: database triggers refuse UPDATE, DELETE and TRUNCATE.
- Evidence: unit 401/401; integration 127/127 in memory and 127/127 on PostgreSQL 16.

## Cycle 2 — 10 Dec 2026: G2 in CI (commit f65e8a25)

- New CI job `supply-chain`: gitleaks over the whole history, Python tests, SBOM of NuGet (CycloneDX) and pnpm
  (`tools/supplychain`), merged and checked against the licence policy; the SBOM is kept as a build artifact. The
  Docker job now waits for it.
- gitleaks found 33 hits in the history; all reviewed and listed with reasons in `.gitleaksignore` (docs examples,
  test fixtures, placeholders, a public logo.dev key). One is a Firebase web key from an unrelated project that was
  committed and later deleted — see known issue 11.
- Evidence: pytest 52/52; real SBOM 728 components, check passed; a planted fake token makes gitleaks fail.

## Cycle 3 — 11 Dec 2026: G2 admin pages and browser test

- SDK `client.technology` and admin pages: registry list with filters and counts, project page (lifecycle, licence,
  repository health with advisories, details, permanent history, edit, inspect, send for approval, ask for licence
  acceptance, remove), SBOM list with import, SBOM page with filters and paging, licence policy matrix with a checker.
- New endpoint `GET /api/v1/technology/access` so pages show only what the person may do.
- Found in the browser test and fixed: a GitHub 403 was always called a rate limit (now only when GitHub says so;
  otherwise GitHub's reason is shown); a 404 on the advisories list counted as "no advisories" (now "unknown", which
  needs a written security review before approval).
- Browser run (desktop, tablet 820 px, iPhone 13), local API and admin on PostgreSQL: added a project, inspected it on
  GitHub, asked for licence acceptance (approved by two other people), finished the reviews, sent it for approval
  (the requester can't approve it; another person did), moved it to Integration; an SSPL library shows "Not allowed"
  with no way to ask for acceptance; imported the CI SBOM (728 components, 727 allowed, 1 for review); filters and
  search work; no page scrolls sideways.
- Evidence: unit 401/401; integration 127/127 in memory and on PostgreSQL; admin vue-tsc only the 12 older errors;
  admin tests 6/6; admin production build passes.
- Next: platform QA sweep (queue item 2).
