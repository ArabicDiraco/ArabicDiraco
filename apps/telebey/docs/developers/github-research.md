# GitHub Developer Platform & SDK Tooling Research (Next Level 09)

| Repository | License | Maintenance | Telebey Decision |
| --- | --- | --- | --- |
| `OpenAPITools/openapi-generator` | **Apache-2.0** | Very High | **Adopted in CI/SDK Pipeline** (`infra/sdk/generate-sdks.sh`) to generate all 8 typed language SDKs from `/api/v1/openapi.json`. |
| `scalar/scalar` | **MIT** | Very High | **Recommended Interactive API Reference Renderer** (modern 3-column MIT drop-in pointing directly to `/api/v1/openapi.json`). |
| `swagger-api/swagger-ui` | **Apache-2.0** | Stable / Mature | **Compatible Fallback** — `/api/v1/openapi.json` is standard OpenAPI 3.1.0 and renders in Swagger UI out of the box. |
| `hoppscotch/hoppscotch` | BUSL 1.1 / OS variants | High | **External Client Recommended** — developers can import `/api/v1/openapi.json` directly into Hoppscotch without Telebey hosting a separate instance. |
| `backstage/backstage` | **Apache-2.0** | Very High (CNCF) | **Not Adopted for External Portal** — designed as a heavy internal microservice catalog; Telebey's native SvelteKit `/developers` portal reuses existing AUTHENTIC identity cleanly. |
