# Rate Limits & Tiered Quotas

## Tiers & Limits

| Plan Tier | Requests / Min | Requests / Day | Upload Limit | Webhook Deliveries / Mo |
|---|---|---|---|---|
| **FREE** | 60 | 10,000 | 100 MB / mo | 1,000 |
| **PRO** | 300 | 100,000 | 10 GB / mo | 50,000 |
| **PARTNER** | 1,200 | 1,000,000 | 100 GB / mo | 500,000 |
| **INTERNAL** | 10,000 | Unlimited | Unlimited | Unlimited |

## Rate Limit Headers
Every API response returns real-time quota tracking headers:
- `X-RateLimit-Limit`: Maximum requests permitted per 60-second window.
- `X-RateLimit-Remaining`: Number of requests remaining in the active window.
- `X-RateLimit-Reset`: Unix timestamp when the active window resets.

### HTTP 429 Too Many Requests
If an application exceeds its plan limit, the API immediately responds with `429 Too Many Requests` and a `Retry-After` header indicating seconds to wait:

```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/json
Retry-After: 60
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1789238460

{
  "success": false,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "Rate limit exceeded for tier 'Free'. Limit is 60 requests per minute."
  },
  "requestId": "6a978f84-bf50-482a-9e1e-d4eb95a8f507"
}
```
