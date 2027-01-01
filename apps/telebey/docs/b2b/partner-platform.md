# Telebey Global B2B Partner & White-Label Platform

Implemented across `src/lib/server/global/partnerEngine.ts`, `src/lib/server/b2b/resellerHierarchy.ts`, and `src/lib/server/b2b/whiteLabel.ts`.

## Multi-Tenant Capabilities

1. **Company Registration & KYB Verification (`/api/v1/b2b/orgs`):**
   - Stores legal name, registration number, VAT ID, target country (`SA`, `AE`, `NL`, `BE`, `EU`), hierarchy level, currency, and verification state (`pending` → `verified` / `rejected` / `suspended`).
   - Only authorized human Administrators can approve or suspend organizations (AI cannot auto-approve).
2. **Organization Teams & Roles:**
   - Multiple users per company (`telebey_b2b_members`) with org-scoped roles: `org_owner`, `org_admin`, `developer`, `finance`, `viewer`.
3. **Strict Multi-Tenant Isolation:**
   - Partner API credentials (`Bearer tbp_...`, stored strictly as SHA-256 hashes) are bound to a single `partnerId` / `orgId`.
   - Attempting to read another tenant's `orgId` returns `403 TENANT_ISOLATION_VIOLATION`.
   - Partner keys are completely blocked from internal `/api/v1/admin/*` and `/api/v1/ops/*` routes (`403 FORBIDDEN`).
4. **White-Label Storefronts (`/api/v1/whitelabel`):**
   - One shared Telebey backend serves isolated tenant branding (`customDomain`, `brandName`, `logoUrl`, `primaryColor`, `accentColor`, `allowedMarkets`, `allowedPlanIds`, `retailMarkupPct`, `paymentMode`, `supportEmail`, `supportUrl`, `notificationTemplates`).
   - Public resolver `GET /api/v1/whitelabel?domain=esim.partner.com` returns ONLY public storefront branding (zero internal org IDs or balances).
   - All logo and support URLs are strictly HTTPS-only and SSRF-validated via `assertSafeOutboundUrl`.
