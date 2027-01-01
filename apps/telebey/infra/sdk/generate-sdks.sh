#!/usr/bin/env bash
# Telebey Automated Multi-Language SDK Generator (OpenAPITools/openapi-generator — Apache-2.0)
# Generates typed SDKs for all 8 supported languages directly from Telebey's validated OpenAPI 3.1 spec.
# Usage: OPENAPI_URL=http://localhost:3006/api/v1/openapi.json ./apps/telebey/infra/sdk/generate-sdks.sh

set -euo pipefail

OPENAPI_URL="${OPENAPI_URL:-http://localhost:3006/api/v1/openapi.json}"
OUT_DIR="${OUT_DIR:-./dist/telebey-sdks}"
SPEC_FILE="$(mktemp /tmp/telebey-openapi-XXXXXX.json)"
trap 'rm -f "$SPEC_FILE"' EXIT

echo "Fetching live OpenAPI spec from $OPENAPI_URL ..."
curl -fsSL "$OPENAPI_URL" -o "$SPEC_FILE"

mkdir -p "$OUT_DIR"

declare -A GENERATORS=(
  ["typescript"]="typescript-fetch"
  ["javascript"]="javascript"
  ["python"]="python"
  ["php"]="php"
  ["csharp"]="csharp"
  ["java"]="java"
  ["swift"]="swift5"
  ["kotlin"]="kotlin"
)

for lang in "${!GENERATORS[@]}"; do
  gen="${GENERATORS[$lang]}"
  echo "Generating Telebey SDK for $lang ($gen)..."
  docker run --rm \
    -v "$(dirname "$SPEC_FILE"):/spec:ro" \
    -v "$(cd "$OUT_DIR" && pwd):/out" \
    openapitools/openapi-generator-cli:v7.10.0 generate \
    -i "/spec/$(basename "$SPEC_FILE")" \
    -g "$gen" \
    -o "/out/telebey-sdk-$lang" \
    --additional-properties="packageName=telebey_sdk,npmName=@telebey/sdk,apiPackage=Telebey.Api"
done

echo "All 8 SDKs generated successfully under $OUT_DIR"
