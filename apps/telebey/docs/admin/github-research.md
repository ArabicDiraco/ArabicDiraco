# GitHub Admin, Workflow & AI Platform Research (Next Level 08)

| Repository | License | Commercial / Operational Assessment | Telebey Decision |
| --- | --- | --- | --- |
| `appsmithorg/appsmith` | Apache-2.0 (Core) / Proprietary (Enterprise SSO & Audit) | Enterprise SSO, SCIM, and audit logs require paid tier; heavy ~8 GB RAM deployment duplicates Telebey's existing SvelteKit UI. | **Not Adopted.** Keep native SvelteKit `/superadmin` UI with full RBAC & audit built in. |
| `nocodb/nocodb` | Sustainable Use License (SUL — fair-code) | Prohibits third-party resale/bundling; enterprise RLS/SSO paid. | **Not Adopted.** Avoids licensing restrictions and raw DB exposure. |
| `n8n-io/n8n` | Sustainable Use License (SUL) / Proprietary `.ee` | Safe for internal ops automation only; strictly prohibited for customer-facing white-label workflow hosting. | **Optional Internal Companion Only.** Do not embed in Telebey B2B/customer portals. |
| `langflow-ai/langflow` | MIT | Permissive Python visual agent builder, but introduces separate Python runtime and elevated RCE/secret-isolation attack surface. | **Reference Only.** Native TypeScript 8-Agent Command Center enforces strict RBAC & zero shell access. |
| `grafana/grafana` | AGPL-3.0 | Safe unmodified for internal SRE/Admin dashboards (`infra/grafana/dashboards/*`); never embed modified code for commercial SaaS resale. | **Integrated (Internal Ops Only).** |
