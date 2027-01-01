# White-Label Web, Custom Domains, Resellers & Branded Mobile Applications

## 1. Multi-Domain & Subdomain Verification

One shared Telebey SvelteKit runtime serves all white-label brands dynamically without deploying separate frontends per tenant.
Each tenant can bind role-specific hostnames (`brand-example.com`, `app.brand-example.com`, `esim.brand-example.com`, `support.brand-example.com`):
1. `POST /api/v1/enterprise/brands` (`action: 'register_domain'`) generates a deterministic DNS ownership challenge (`_telebey-verify.<host>` TXT record) and CNAME target (`edge.whitelabel.telebey.com`).
2. `POST /api/v1/enterprise/brands` (`action: 'verify_domain'`) validates the TXT token, flips status to `verified_ssl_active` (`acme_tls_issued`), and activates public storefront resolution.
3. All logo, favicon, and legal URLs pass `assertSafeOutboundUrl()` (SSRF protection) and strict hex color validation.

## 2. Enterprise Partner Dashboard & Reseller Network

- Live UI: `/enterprise` (`apps/telebey/src/routes/enterprise/+page.svelte`) powered by `GET /api/v1/enterprise/dashboard` and `POST /api/v1/enterprise/ai`.
- Hierarchical reseller depth is strictly capped (`maxResellerDepth <= 3`: Telebey → Enterprise Partner → Reseller → Sub-Reseller).
- Every sale automatically computes `wholesaleCostMinor`, `platformFeeMinor` (`tx_fee_bps`), `resellerCommissionMinor`, and `partnerNetMarginMinor`, posting a balanced double-entry journal (`SUM(debits) === SUM(credits)`) and flagging negative-margin anomalies (`fraudFlag`).

## 3. Branded iOS & Android Mobile Applications (App Store & Play Store Realities)

Changing runtime colors/logos alone is **not sufficient** for Apple App Store or Google Play white-label distribution:
- **Apple App Store Guideline 4.2.6:** Commercial template/white-label apps must be published under **each Enterprise Partner's own Apple Developer Organization account** (distinct Team ID, Bundle ID `com.<brand>.telecom`, APNs key, signing certificates, privacy policy, and support URL).
- **Google Play:** Requires distinct `applicationId` (`packageNameAndroid`), Play App Signing keystore, FCM project, and partner Data Safety declaration.
- **Automated Build Pipeline:** Use parameterized Expo CNG / EAS Build profiles (one build profile per tenant injecting `appName`, `bundleIdIos`, `packageNameAndroid`, `deepLinkScheme`, icons, splash screens, and API base URL from `GET /api/v1/enterprise/brands`) while sharing 100% of the mobile codebase and `/api/v1/*` backend APIs.
