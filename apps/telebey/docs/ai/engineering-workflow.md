# AI-Assisted Engineering & B2B Business Operations Workflow

## 1. Ten-Step GitHub-First AI Engineering Workflow
1. **Inspect Existing Telebey Code:** Map current modules, schemas, and tests (`docs/evolution/CAPABILITY_MATRIX.md`).
2. **Search GitHub First:** Evaluate maintained open-source repositories via live metadata before writing new code.
3. **Audit Licenses & Risks:** Classify every candidate (A–E) and flag AGPL/SSPL/RSAL constraints (`docs/github/license-register.md`).
4. **Compare Capabilities:** Verify whether the candidate extends Telebey via adapter or duplicates working code.
5. **Design Minimal Adapter:** Define clean TypeScript interfaces (`ITelecomProvider`, `tmfAdapter.ts`, `cgratesAdapter.ts`).
6. **Implement Incrementally:** Extend existing tables/routes without deleting or breaking legacy APIs.
7. **Generate Automated Tests:** Cover happy paths, RBAC, multi-tenant isolation, SSRF, idempotency, and regressions.
8. **Execute Full Verification:** Run `svelte-check`, production build, all test suites, and secret-leak scan.
9. **Document Changes:** Record architecture, runbooks, and Before/Change/After/Result metrics.
10. **Human Review & Staging Gate:** Require explicit human approval before production deployment.

## 2. AI B2B Operations Guardrails (`POST /api/v1/b2b/ai-ops`)
- Authorized admins can query `partner_onboarding_guide`, `product_recommendations`, `wholesale_margin_analysis`, `sales_and_reseller_report`, and `api_integration_troubleshoot`.
- **Hard Guardrails:** `mutationsExecuted: false`, `autoApprovalBlocked: true`, `balanceModificationBlocked: true`. AI never approves companies, modifies financial balances, issues refunds, or alters production configurations.
