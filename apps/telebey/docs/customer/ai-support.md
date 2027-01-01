# AI Customer Support Assistant

Implemented in `src/lib/server/customer/aiCustomerAssistant.ts` and exposed at `POST /api/v1/customer/ai-assistant`.

## 1. Capabilities

Assists authenticated customers with:
- eSIM installation (iOS 17.4+ Universal Link & Android `EuiccManager` guidance + honest Dubai SPN status)
- SIM activation diagnostics
- Confirmed data usage & roaming explanations (never shows estimates as confirmed)
- Product & package recommendations backed by active market availability
- Billing, payment methods, invoices, and human support escalation (`/help`)

## 2. Strict Customer Isolation & Confirmation Guardrails

1. **Zero Cross-Customer Access:** Queries only the authenticated `event.locals.user`'s own lines, orders, and `public` verified knowledge articles. Any prompt naming another customer's email or asking for another user's account/billing/eSIM data is blocked immediately with HTTP `403 CROSS_CUSTOMER_ACCESS_BLOCKED`.
2. **Mandatory Confirmation Before Financial Actions:** Prompts asking to buy, top up, renew, refund, or cancel return `mutationsExecuted: false`, `requiresExplicitConfirmation: true`, and a structured `confirmationProposal` directing the customer to explicit checkout or account confirmation.
3. **Full AI Observability:** Every interaction logs a Langfuse-compatible trace in `telebey_ai_traces` under `agentId: 'customer_support'`.
