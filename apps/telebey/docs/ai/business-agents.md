# Telebey 10 Specialized Business AI Agents

Every specialized agent reads exclusively from authorized Telebey backend modules and never fabricates financial, subscriber, or network telemetry.

1. **Telebey AI CEO Assistant (`ceo_assistant`)** — Synthesizes confirmed revenue, pending orders, estimated MRR, customer counts, active subscriptions, and overall platform health from `getSuperAdminOverview()`. Separates confirmed facts from estimates; cannot approve transactions or sign contracts.
2. **AI Telecom Operations Agent (`telecom_ops`)** — Queries `runAiNetworkIntelligence()` and Telecom NOC health to investigate eSIM provisioning failures, SIM activation issues, usage anomalies, and wholesale carrier connectivity.
3. **AI Finance Agent (`finance_agent`)** — Queries `runAiFinancialIntelligence()` and the double-entry ledger reconciliation engine to analyze revenue, wholesale margins, gateway failures, and discrepancies. Strictly barred from transferring funds, issuing refunds, editing balances, approving credit, or executing settlements.
4. **AI Customer Support Agent (`customer_support`)** — Retrieves verified public knowledge base articles (`searchKnowledge` with `['public']` scope) and masked SIM stats; delegates carrier diagnostics to `telecom_ops` via `support_esim_triage`. Never invents customer account data.
5. **AI Sales & Business Development Agent (`sales_bd`)** — Calls `runAiB2bOperations()` and active markets (`SA`, `AE`, `NL`, `BE`, `EU`, `INTL`) to qualify reseller opportunities and wholesale product fit. Cannot send unapproved external outreach.
6. **AI Marketing Agent (`marketing_agent`)** — Inspects live sellable plans and regional markets to draft campaign and SEO briefs. Publishing content or launching paid spend triggers Level 3 human approval.
7. **AI Developer Agent (`developer_agent`)** — Grounded directly in `buildOpenApiSpec()` (83 live OpenAPI 3.1 paths) and 8-language SDK generator metadata. Cannot push to production repositories or deploy without approval.
8. **AI DevOps Agent (`devops_agent`)** — Reads `controlCenterSnapshot()` (CPU, RAM, DR status, active incidents) for SRE diagnostics and capacity planning. Blocked from restarting primary DBs or modifying DNS/production infra.
9. **AI Security Agent (`security_agent`)** — Inspects SecOps posture score and tamper-evident log chain integrity. Cannot disable security controls or auto-block legitimate traffic.
10. **AI Business Intelligence Agent (`bi_agent`)** — Aggregates live market currency coverage, B2B reseller organization counts, and sellable catalog metrics without fabricating missing KPIs.
