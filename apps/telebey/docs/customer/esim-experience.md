# Telebey 10-Step eSIM Customer Experience

Implemented in `src/lib/server/customer/esimJourney.ts` and exposed at `GET /api/v1/customer/esim-journey`.

## 1. End-to-End 10-Step Customer Workflow

1. Browse available eSIM products
2. Select destination or country
3. Compare packages
4. Purchase eSIM
5. Receive provider provisioning confirmation
6. Access iOS & Android installation instructions
7. Install eSIM profile on device
8. Track provider-confirmed activation
9. Monitor confirmed carrier usage
10. Purchase additional data when needed

## 2. Platform-Native Installation Guidance

- **iOS 17.4+:** Automatically constructs Apple's native Universal Link (`https://esimsetup.apple.com/esim_qrcode_provisioning?carddata=<LPA>`) plus QR code and manual SM-DP+ / Matching ID fallback. Requires zero restricted Apple MNO carrier entitlements.
- **Android 9+ (API 28+):** Provides structured `EuiccManager` LPA payload (`LPA:1$<smdp>$<matchingId>`) plus QR code and manual Settings fallback.

## 3. Activation & Dubai SPN Truthfulness Guards

- `activationConfirmedByProvider` returns `true` **only** when `sim.status === 'active'` and a provider confirmation timestamp (`sim.activatedAt`) is recorded. Telebey never claims an eSIM is active before carrier confirmation.
- `spnGovernance` exposes `spnStatus()` — custom SPN `TELEBEY` is never promised until verified on a real physical eSIM in Dubai across **du** and **Etisalat** on both iPhone and Android.
