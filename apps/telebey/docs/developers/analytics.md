# Developer API Analytics

Implemented in `src/lib/server/developers/devAnalyticsAndAi.ts` (`GET /api/v1/developers/analytics`).

## Real Telemetry Metrics
Reads directly from `telebey_dev_api_metrics` scoped to the developer's application (or global/filtered `?appId=` for admins):
- `totalRequests`, `successfulRequests` (2xx/3xx), `failedRequests` (4xx/5xx)
- `avgLatencyMs` overall and per endpoint
- Breakdown by endpoint (`byEndpoint`) and HTTP status code (`byStatusCode`)
- Pairs with `/api/v1/developers/webhooks` delivery logs for complete integration observability.
