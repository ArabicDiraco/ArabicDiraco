# Automated Multi-Language SDK Generation

Telebey generates typed SDKs directly from the live validated OpenAPI 3.1 contract (`/api/v1/openapi.json`) using **`OpenAPITools/openapi-generator` (Apache-2.0)** via `infra/sdk/generate-sdks.sh`.

## Supported SDK Targets (8 Languages)
1. **TypeScript** (`typescript-fetch`)
2. **JavaScript** (`javascript`)
3. **Python** (`python`)
4. **PHP** (`php`)
5. **C#** (`csharp`)
6. **Java** (`java`)
7. **Swift** (`swift5`)
8. **Kotlin** (`kotlin`)

## Running SDK Generation
```bash
OPENAPI_URL=http://localhost:3006/api/v1/openapi.json \
OUT_DIR=./dist/telebey-sdks \
./apps/telebey/infra/sdk/generate-sdks.sh
```
Generating SDKs from OpenAPI eliminates manually maintained client drift across all 8 languages.
