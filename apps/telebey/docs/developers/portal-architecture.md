# Telebey Developer Portal Architecture (`developers.telebey.com`)

The Telebey Developer Portal (`/developers` UI + `/api/v1/developers/*`) extends Telebey's existing SvelteKit platform and AUTHENTIC identity system—zero separate user store and zero duplicated business logic.

```mermaid
flowchart LR
    Dev["External Developers & Partners\ndevelopers.telebey.com"] --> UI["/developers Portal UI\nMarketplace · OpenAPI 3.1 · AI Assistant"]
    Dev --> OAuth["POST /api/v1/developers/oauth/token\nOAuth 2.0 client_credentials"]
    OAuth --> Tok["Scoped Bearer Token\ntb_tok_sbx_* / tb_tok_live_*"]
    Tok -->|Sandbox Only| Sbx["Isolated Sandbox Engine\n(telebey_sandbox_records)"]
    Tok -->|Approved Live| Pub["External APIs\nCustomer · Product · Telecom · Financial · Partner"]
    Tok --> WH["Developer Webhook Manager\nHMAC-SHA256 · SSRF Guard · Replay"]
    Tok --> Ana["Developer Analytics\nRequests · Status · Latency"]
```

## Core Isolation Boundary
`hooks.server.ts` isolates `Bearer tb_tok_*` from `adminVerdict`, guaranteeing external developer applications can **never** acquire internal `/api/v1/admin/*`, `/api/v1/ops/*`, or `/api/v1/superadmin/*` access.
