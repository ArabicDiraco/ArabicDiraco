# Sequential Invoicing, Credit Notes & ERPNext Accounting Bridge

Implemented in `src/lib/server/finance/invoicingAndRecon.ts` (`GET/POST /api/v1/finance/invoices`).

## Audit-Ready Invoicing
- Sequential gap-free numbering: `INV-YYYY-000001` (customer, business, reseller invoices) and `CN-YYYY-000001` (credit notes).
- Captures immutable original currency, subtotal, regional VAT rate (`SA` 15%, `AE` 5%, `NL`/`BE` 21%), VAT minor amount, total, and timestamped FX rate to USD.
- Every invoice and credit note automatically posts a balanced double-entry journal to `telebey_gl_journals` separating receivable, revenue/refund expense, and `LIABILITY:VAT_PAYABLE:<COUNTRY>`.

## ERPNext Evaluation (GPL-3.0 Isolation)
- `frappe/erpnext` (`GPL-3.0`) is a mature standalone accounting ERP. To protect Telebey's proprietary codebase from GPL-3.0 copyleft contagion, Telebey does **not** embed Frappe/ERPNext code; instead, sequential invoices and balanced GL journals are structured for clean external REST API export to an isolated ERPNext instance when corporate accounting scale requires it.
