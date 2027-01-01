# Enterprise White-Label AI Automation (9 Specialized Agents)

Implemented in `src/lib/server/enterprise/enterpriseAiAgents.ts` and exposed at `GET/POST /api/v1/enterprise/ai`.

## Registered Enterprise AI Agents

1. **`enterprise_onboarding`** — Audits KYB approval state, verified domains, active catalog count, and residency readiness.
2. **`whitelabel_config`** — Checks brand identity completeness, localized legal URLs, and App Store Guideline 4.2.6 publishing requirements.
3. **`telecom_product`** — Analyzes tenant product assortment across Country/Regional/Global eSIMs and assigned providers.
4. **`pricing_intelligence`** — Evaluates average partner gross margin vs platform fees and reseller commission splits.
5. **`reseller_management`** — Monitors child reseller hierarchy depth compliance and fraud flags.
6. **`partner_support`** — Assists partners with Bearer `tbe_...` auth, webhook HMAC verification, and API error codes.
7. **`billing_analysis`** — Summarizes verified gross revenue, wholesale costs, platform fees, commissions, and partner net margin.
8. **`security_monitoring`** — Audits active API keys, tenant audit trail volume, and MFA/key-rotation posture.
9. **`partner_performance`** — Generates an executive KPI summary strictly from the tenant's verified data.

## Isolation & Safety Guarantees

- Every agent executes strictly on `getEnterpriseDashboardSnapshot(caller.tenantId)` — cross-tenant queries are impossible.
- Privilege escalation prompts are blocked (`403 AI_PRIVILEGE_ESCALATION_BLOCKED`).
- Prompts requesting suspension, refunds, fee waivers, wholesale changes, or payouts never mutate (`mutationsExecuted: false`) and automatically create a human `ApprovalRequest` (`APR-...`).
- Every execution logs into `telebey_ai_traces` and `telebey_tenant_audit_logs`.
