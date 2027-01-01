# Telebey Website Customer Dashboard

The website customer dashboard (`apps/telebey/src/routes/account/+page.server.ts` & `+page.svelte`) reuses the established Telebey design system (`AccountShell.svelte`, `app.css`) while hydrating directly from `getCustomerSuperAppSnapshot()` and `buildCustomerEsimExperience()`.

## 1. Displayed Customer Data

- **Account & Unified Identity:** Display name, verified email, phone, active web sessions, registered mobile devices, loyalty tier, and referral code.
- **Active Lines, SIM & eSIM Status:** Provider-backed status badges, ICCID, renewal dates, and 10-step eSIM activation progress.
- **Honest Usage Reporting:** Every subscription carries `usageConfidence`:
  - `confirmed_by_provider`: Displayed only when authoritative provider sync (`sim.usageAt`) exists.
  - `pending_provider_sync`: Clearly flagged with `isEstimated: false` so estimated usage is never presented as confirmed carrier consumption.
- **Billing, Payments & Support:** Latest orders, invoices, payment history, open support tickets, and inline **Telebey AI Customer Assistant** with one-click human escalation (`/help`).

## 2. Design & Accessibility Compliance

- Zero new frontend frameworks introduced; preserves SvelteKit SSR, RTL/LTR Arabic & English support (`$l`, `$t`, `<bdi>`), responsive mobile layout, loading/error states, and `Cache-Control: private, no-store` on authenticated views.
