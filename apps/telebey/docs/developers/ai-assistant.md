# Grounded AI Developer Assistant

Implemented in `askAiDeveloperAssistant()` (`src/lib/server/developers/devAnalyticsAndAi.ts`) and exposed at `POST /api/v1/developers/ai-assistant` and inside `/developers`.

## Anti-Hallucination & Grounding Rules
- Queries ONLY Telebey's live `buildOpenApiSpec()`, `API_MARKETPLACE_CATALOG`, `ALLOWED_DEV_SCOPES`, and `DEV_WEBHOOK_EVENTS`.
- Guarantees `inventedEndpoints: false`—every suggested path is verified against the active OpenAPI 3.1 schema.
- Explains OAuth 2.0 `client_credentials`, webhook HMAC verification, error codes (`401`/`403`/`409`/`429`), and generates copy-ready integration snippets in all 8 SDK languages (`typescript`, `javascript`, `python`, `php`, `csharp`, `java`, `swift`, `kotlin`).
