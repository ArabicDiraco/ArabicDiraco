# Developer Webhook Management

Implemented in `src/lib/server/developers/devWebhooks.ts` (`GET/POST /api/v1/developers/webhooks`).

## 11 Supported Event Categories
`customer.created`, `subscription.created`, `subscription.activated`, `subscription.suspended`, `sim.activated`, `esim.provisioned`, `usage.updated`, `payment.completed`, `payment.failed`, `invoice.created`, `refund.completed`.

## Security & Reliability
- **HTTPS + SSRF Protection:** All registered webhook URLs must pass `assertSafeOutboundUrl(..., { allowHttp: false })` (blocks private RFC1918, loopback, and cloud metadata IPs).
- **Encrypted Secret Storage & Rotation:** Signing secrets (`whsec_tb_...`) are AES-GCM sealed at rest via `vault.ts` and support instant rotation (`action: "rotate_secret"`).
- **Replay Protection & Verification:** Every delivery computes `X-Telebey-Signature = sha256=HMAC_SHA256(secret, "${timestamp}.${rawBody}")` alongside `X-Telebey-Timestamp` and unique `eventId`, with full delivery logs and safe manual replay (`action: "replay"`).
