# Customer Management Center

Implemented in `searchSuperAdminCustomers()` (`src/lib/server/superadmin/businessOverview.ts`) and `GET /api/v1/superadmin/customers`.

## Capabilities & Privacy Controls
- Search and filter customers by name or email (`?q=...`), surfacing SIM counts, active lines, order counts, confirmed spend, recent security events, and last activity timestamp.
- Strictly gated by `customers:read_all` RBAC permission.
- **Mandatory Audit Logging:** Every customer directory search automatically appends a tamper-evident `customer.directory.search` record to `telebey_governance_audit` capturing the employee identity, query string, and match count.
