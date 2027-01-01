# Telecom Usage-Based Billing Integration

Implemented in `src/lib/server/finance/usageBilling.ts` (`GET/POST /api/v1/finance/usage-billing`), bridging `src/lib/server/telecom/usageEngine.ts` with `doubleEntryLedger.ts`.

## Zero-Duplicate Billing Guarantees
1. Consumes authoritative deduplicated carrier usage events from `telebey_usage_events`.
2. `telebey_usage_charges` enforces `UNIQUE (usage_event_id)`—running billing repeatedly skips already-billed events (`skippedAlreadyBilled`), preventing duplicate customer charges.
3. Rates data (domestic vs roaming), voice minutes, and SMS into target currency via `multiCurrency.ts` and posts a balanced double-entry journal traceable directly back to the source carrier `eventId`.
