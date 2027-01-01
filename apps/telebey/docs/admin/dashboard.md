# Super Admin Dashboard & Business Overview

Served at `/superadmin` (UI) and `GET /api/v1/superadmin/overview` (API).

## 18 Managed Sections
`business_overview`, `customers`, `telecom_providers`, `subscriptions`, `sim_and_esim`, `products`, `pricing`, `payments`, `billing`, `resellers`, `distributors`, `partner_management`, `api_management`, `server_infrastructure`, `security`, `ai_operations`, `reports`, and `system_configuration`.

## Financial Transparency Separation
Every executive overview strictly separates:
- **Confirmed:** Paid/fulfilled order revenue, captured payment gateway intents, issued sequential invoices, and billed usage charges.
- **Pending:** Processing orders and initiated/authorized unsettled payment intents.
- **Estimated:** Projected MRR, wholesale cost estimate, and estimated gross margin.

## Filters & Authorized Report Export
- Supports `country` (`SA`, `AE`, `NL`, `BE`, `EU`), `currency` (`SAR`, `AED`, `EUR`, `USD`, `GBP`), and `provider` query filters.
- `GET /api/v1/superadmin/overview?export=csv` requires `reports:export` permission and writes a tamper-evident `report.export.csv` audit record.
