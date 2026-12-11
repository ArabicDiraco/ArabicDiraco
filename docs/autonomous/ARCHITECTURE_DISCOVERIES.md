# Architecture discoveries

Things learned by reading the code that are not obvious from the folder names. Newest first.

## 10 Dec 2026 — starting state of the autonomous run

- **One API, Clean Architecture** (`src/`): `Domain` (entities), `Application` (services, DTOs, rules), `Infrastructure`
  (EF Core on PostgreSQL, background workers), `Api` (37 v1 controllers). .NET 9; CI builds with .NET 9.
- **Schema changes go through `CmsMigrator`**, not EF migrations: an ordered list of `CmsMigration(id, description,
  statements)` recorded in `CmsSchemaMigrations`. Most steps take the EF-generated `CREATE TABLE` for the new tables
  (`SiteContentBootstrap.BuildStatements`) and add PostgreSQL guard triggers by hand (audit chain, approval votes,
  ledger immutability). Statements must be safe to run twice.
- **Every service starts with the permission engine**: `CmsAccessService.RequireUserId()` then
  `RequireAsync(resource, action)`. Not-allowed reads become "not found", so other people's records don't leak.
  Changes are written with `CmsAudit.Add(...)` in the same `SaveChanges` as the change itself.
- **Approvals** wrap high-impact operations: the service checks `CmsGovernance` for the operation's impact class and
  either runs it or creates an approval request; only actors of type *user* can decide.
- **Frontends**: `apps/web` (SvelteKit, main site, house style in `DESIGN.md`), `apps/portal` (SvelteKit, product
  sites by host name), `apps/admin` (Nuxt 4, auto-imported components/composables), `apps/diraco` (old corporate site,
  duplicate of pages now in `apps/web`). All call the API through `packages/arabicdiraco-sdk-typescript`.
- **Identity** lives in a separate repository (auth.diraco.com). The API still has its own users table; linking them
  is E3 and waits for the owner.
- **Events**: a transactional outbox with background dispatch exists; there is no registry of event types or schemas.
- **CI** (`.github/workflows/ci.yml`): build and test, vulnerable-package scan, Docker build (push only from `main`).
  No SBOM, no licence check, no secret scan — G2 adds them (job `supply-chain`, 10 Dec 2026).
- **Approval inputs are `jsonb`** in PostgreSQL (`CmsApprovalRequests.InputJson`): they can't be searched with a text
  `LIKE`; load the candidates and read the JSON in code, as `TechnologyRegistryService.PendingAsync` does.
- **One licence policy, two readers**: `src/ArabicDiraco.Application/Technology/licence-policy.json` is embedded in the
  API and read by `tools/supplychain` in CI; `tools/supplychain/testdata/policy-vectors.json` is run by both test suites
  so they can't drift apart.
- **GitHub's API** answers 404 for things it won't show (private repositories, advisories without access) and 403 both
  for rate limits and for refusals; only the `x-ratelimit-remaining: 0` header (or 429) means a rate limit.
