# Enterprise Super Admin RBAC & Access Control

Implemented in `src/lib/server/core/rbac.ts` alongside `adminDoor.ts` (MFA/passkey + session revocation).

## Enterprise Role Hierarchy
| Role | Scope |
| --- | --- |
| `SUPER_ADMIN` | Full governance, role management, approvals, configuration, AI commands |
| `PLATFORM_ADMIN` | Operations, customers, telecom, B2B, notifications, reports, approvals |
| `ADMIN` | Legacy full operational admin (preserved for backward compatibility) |
| `TELECOM_ADMIN` | MNO operators, providers, SIM/eSIM provisioning, roaming, NOC, AI commands |
| `FINANCE_ADMIN` | Payments, double-entry ledger, invoices, refunds, settlements, approvals |
| `TECHNICAL_ADMIN` | Infrastructure Control Center, self-healing, webhooks, configuration |
| `SECURITY_ADMIN` | Tamper-evident audit logs, SecOps, webhook/firewall review, approvals |
| `CUSTOMER_SUPPORT` | Customer directory search, case triage, read-only billing/provider status |
| `TELECOM_OPERATOR` | SIM/eSIM lifecycle operations & provider health checks |
| `BUSINESS_ANALYST` | Read-only executive metrics, BI AI commands, CSV report exports |
| `READ_ONLY_ADMIN` | Read-only visibility across metrics, audit logs, and agent metadata |
| `CUSTOMER` | Self-service subscriber only (`403 FORBIDDEN` on all Super Admin APIs) |
