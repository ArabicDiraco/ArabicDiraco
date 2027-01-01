# GitHub-First Open-Source Research (Customer Super App — Next Level 11)

Before extending Telebey's customer identity, website dashboard, and mobile architecture, we evaluated the target open-source repositories on licensing, maintenance, security, and fit with existing infrastructure.

## Evaluation Matrix

| Project | Repository | License | Maintenance & Security | Classification | Telebey Decision |
|---|---|---|---|---|---|
| **NextAuth.js / Auth.js** | `nextauthjs/next-auth` (`@auth/sveltekit`) | ISC (permissive) | Active community maintenance; v5/Auth.js had an extended beta cycle and steward transitions. Supports SvelteKit via `@auth/sveltekit`, requiring `AUTH_SECRET` & `AUTH_TRUST_HOST`. | **C — Reference Only** | **Do not replace** Telebey's working AUTHENTIC identity & session infrastructure (`authenticAuth.ts`, `sessions.ts`, `/api/v1/auth`). Preserving AUTHENTIC avoids duplicate user tables and breaking live sessions while keeping clean OAuth/OIDC parity. |
| **React Native** | `facebook/react-native` | MIT (permissive) | Actively maintained by Meta & ecosystem; New Architecture (Fabric/TurboModules) production-ready across iOS & Android. | **A — Ready (Shared Mobile Foundation)** | Approved for cross-platform iOS & Android Super App clients consuming Telebey's unified `/api/v1/customer/*` APIs without duplicating backend business logic. |
| **Expo** | `expo/expo` | MIT (permissive) | Actively maintained; Continuous Native Generation (CNG), `expo-secure-store` (Keychain/Keystore), `expo-notifications` (APNs/FCM), and EAS Build. | **A — Ready (Managed Native Toolchain)** | Approved for Telebey iOS & Android mobile builds using **Expo Development Builds** (physical devices required for eUICC/eSIM testing; simulators do not support eUICC). |
| **iOS/Android eSIM Modules** | `expo-esim-utils` / native `EuiccManager` + Apple Universal Links | MIT | Apple restricts `CTCellularPlanProvisioning.addPlan` (`com.apple.CommCenter.fine-grained`) to licensed MNOs; iOS 17.4+ Universal Link (`https://esimsetup.apple.com/esim_qrcode_provisioning?carddata=...`) works for MVNOs/travel eSIMs without special carrier entitlements; Android 9+ uses `EuiccManager`. | **A — Adopted Pattern** | Backend (`esimJourney.ts`) directly generates Apple iOS 17.4+ Universal Links and Android `EuiccManager` LPA payloads from certified provider activation codes. |

## Summary

Telebey preserves its existing SvelteKit website (`apps/telebey`) and AUTHENTIC customer identity without introducing redundant auth stacks or frontend rewrites, while standardizing a single `/api/v1/customer/*` contract shared across Web, React Native/Expo iOS, and Android apps.
