# Telebey Automated Testing Strategy

All backend changes must pass the automated test suite against the compiled production bundle (`pnpm -C apps/telebey build`) before deployment.

## Test Suites (`apps/telebey/tests/`)

| Suite | Coverage |
| --- | --- |
| `tests/next-level-02.test.mjs` | All 14 `/api/v1/*` domain routes, 7-role RBAC enforcement, `MockTelecomProvider` + capability discovery + SPN gate, signed webhook verification + replay protection + deduplication, async job queue + DLQ, circuit breaker & financial retry idempotency guardrail, 50-request concurrent load smoke test, Prometheus metrics verification |
| `tests/api-v1.test.mjs` | Core `/api/v1/{health,openapi.json,plans,me,devices,sims,orders,metrics}`, correlation IDs, Stripe/order idempotency conflict detection, legacy `/api/telebey/*` backward compatibility |
| `tests/backup.test.mjs` | Encrypted SQLite backup creation, cross-key (`DATA_KEY`) restore verification, data integrity |
| `tests/slack.test.mjs` | Slack signing secret verification, `/telebey` command, interactive approval buttons, zero-secret exposure |
| `tests/plans.test.mjs` | Plan catalogue rendering and pricing integrity |

## Running Tests Locally

```bash
# 1. Typecheck (must pass with 0 errors)
pnpm -C apps/telebey check

# 2. Build production bundle (required before running openSite() integration tests)
pnpm -C apps/telebey build

# 3. Execute all suites
cd apps/telebey && node --test \
  tests/next-level-02.test.mjs \
  tests/api-v1.test.mjs \
  tests/backup.test.mjs \
  tests/slack.test.mjs \
  tests/plans.test.mjs
```

## Safe Testing Rules

- Always use `SUPPLIER=mock` (the built-in `MockTelecomProvider`) in automated CI/integration tests so tests never call real telecom carriers or modify live customer SIMs.
- Always run Stripe checks in test mode with synthetic test keys.
