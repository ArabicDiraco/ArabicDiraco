# Real-Time Deduplicated Usage Management & TMF635/677

Implemented in `src/lib/server/telecom/usageEngine.ts` (`GET/POST /api/v1/telecom/usage`) and exposed in TM Forum Open API format via `GET /api/v1/tmf/usageManagement/v4/usage` (TMF635) and `GET /api/v1/tmf/usageConsumption/v4/usageConsumptionReport` (TMF677).

## Anti-Double-Charge & Audit Guarantees
1. **Strict Deduplication:** `telebey_usage_events` enforces `UNIQUE (source, event_id)`. Replaying an identical carrier CDR or webhook callback returns `deduplicated: true` without incrementing `data_mb`, `voice_sec`, or `sms_count` a second time.
2. **Full Traceability:** Every event stores `source`, `eventId`, `subscriptionId`, `iccid`, `sessionId`, `isRoaming`, `countryCode`, `networkName`, `reconciliationStatus`, `measuredAt`, and `ingestedAt`.
3. **Real-Time Threshold Alerts:** Ingestion recalculates remaining allowance immediately and publishes `USAGE_80_WARNING`, `USAGE_95_CRITICAL`, and `USAGE_100_EXHAUSTED` events to `realtimeBus.ts`.
