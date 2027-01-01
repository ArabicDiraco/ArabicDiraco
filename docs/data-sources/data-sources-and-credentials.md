# Product Data Sources & Credential Setup Guide

All external credentials are encrypted at rest inside Telebey's AES-256-GCM keyring (`apps/telebey/src/lib/server/vault.ts`) and are **never** stored in plaintext, exposed to frontend bundles, or committed to Git.

## Configured Data Sources

| Source ID | Name | Status Out of the Box | Credentials Required | Setup Location |
| --- | --- | --- | --- | --- |
| `open_icecat` | **Open Icecat Live API** | **Active (Verified Live)** | Optional `username` (defaults to `openIcecat-live`) and optional `apiToken` for Full Icecat paid catalog | Admin → Global Catalog → Data Sources |
| `techspecs` | **TechSpecs v4 API** | Credentials Required | `apiId` (`TECHSPECS_API_ID`) and `apiKey` (`TECHSPECS_API_KEY`) from `https://techspecs.io` | Admin → Global Catalog → Data Sources |
| `gs1` | **GS1 GTIN & Digital Link** | **Active (Local Modulo-10)** | Optional `apiKey` if subscribing to GS1 Verified by GS1 cloud registry (`https://www.gs1.org`) | Admin → Global Catalog → Data Sources |
| `manufacturers` | **Manufacturer Official Feeds** | Ready | Optional `feedUrl` / `apiKey` per authorized brand partner (Apple, Samsung, Google, Sony, Xiaomi, OnePlus, Lenovo, HP, Dell, ASUS, JBL, Bose, Garmin) | Admin → Global Catalog → Data Sources |
| `suppliers` | **Authorized Supplier Feeds** | Ready (JSON/XML/CSV) | Optional `feedUrl`, `apiKey`, `username` for Ingram Micro / TD SYNNEX / regional GCC/EU authorized distributors | Admin → Global Catalog → Data Sources or Import Center |

## How to Add Paid Credentials

1. Sign in to **Telebey Admin** (`https://admin.telebey.com`) and complete your second-step verification.
2. Navigate to **Telebey ApiGate & Router → Global Catalog & Stores → Global Catalog (PIM) → Data Sources**.
3. Enter your credentials for the desired source and click **Save Encrypted Credentials**.
4. Click **Test Connection** to verify live connectivity and HTTP status before running an import batch.
