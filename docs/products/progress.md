# Multi-product platform: progress

Plan and decisions: [architecture.md](architecture.md). Each phase is tested on the in-memory database and on
PostgreSQL 16, run in a browser, and committed to the pull request.

| Phase | Status |
|---|---|
| 1. Multi-domain engine | **Done** (10 Dec 2026) |
| 2. Product registry | **Done** (10 Dec 2026) |
| 3. Central identity integration | Next |
| 4. Product membership and authorization | Not started |
| 5. Template and theme switching | Not started |
| 6. Product-specific customer portals | Not started |
| 7. Insurance and car finance modules | Not started |
| 8. Product-specific admin workspaces | Not started |
| 9. AI product generator | Not started |
| 10. Security, testing and production readiness | Not started |

## Phases 1–2: domain engine and product registry

### What works

- **Product registry** (API, `products` platform module, can be switched off):
  - Create, list, update a product: key, name, description, maintenance message, settings (SEO, support contact,
    default language, analytics).
  - Status:
    - Draft → live → maintenance → retired.
    - Going live needs an active primary domain.
    - Only a draft that was never live can be deleted, and only after typing its key.
- **Domain registry:**
  - Any number of domains per product (limit set in configuration).
  - One primary per product; secondary domains can redirect to it.
  - Hosts are normalised: lower case, punycode for Arabic names.
  - Each host belongs to one product only.
  - Reserved platform hosts (API, auth, admin, media) are refused.
  - No domain is written in code: the platform domains, reserved hosts and the portal's DNS target are configuration.
- **Domain verification:**
  - "Check now" and a background check (every 10 minutes, each domain every 6 hours) call
    `https://<host>/.well-known/diraco-portal` with a random challenge.
  - The domain counts as connected only when the portal echoes the challenge and the host.
  - The check records the TLS certificate (valid, expiring within 21 days, invalid) and its issuer.
  - The check never follows redirects, and refuses private and reserved network addresses (also after DNS resolution,
    so DNS rebinding to an internal address is refused).
  - Results are audited, and the background check writes only when a status changes.
- **Resolution:**
  - `GET /api/v1/products/resolve?host=` returns the live product for a host.
  - The answer includes its primary host, whether to redirect, its public settings and its modules.
  - Drafts and retired products are never returned.
  - Anonymous, rate-limited per IP, cached for 30 seconds and cleared on every change.
- **Permissions** go through the central engine:
  - Resources `products` (create) and `product:{key}` (read, update, publish, delete), with `product:*` for all.
  - A user who may not read a product gets 404, not 403, so product keys don't leak.
  - Rules can require approval: "put live" and "delete" then become requests in the approval inbox, carried out as the
    requester once approved.
- **Product Management Center** (admin, Websites → Products):
  - **Product list:** status tabs and tiles.
  - **New product dialog:** suggests the key and the host.
  - **Product page:** with these tabs:
    - **Domains:** check status, TLS, the DNS record to add, primary and redirect controls.
    - **Settings.**
    - **Modules:** the first module is "Pages and navigation", which shows a website from the content system.
    - **Activity:** this product's audit trail.
  - It's also in the Ctrl+K search and the "+ New" menu, and shown only to people with product permissions.
- **Portal** (`apps/portal`, new SvelteKit app, one deployment for every product):
  - Resolves the request's host through the registry on every request, and caches answers for 30 seconds.
  - Unknown host: 404. Secondary domain: 308 to the primary. Maintenance: 503 with the message. Registry down: 503,
    not cached.
  - Renders the product's pages, menu, footer, SEO tags and analytics from the content module.
  - Strict content security policy with nonces. Links in content are limited to http(s), mailto, tel and paths.
  - Answers the domain check at `/.well-known/diraco-portal`.

### Database changes

Migration `20261210_04_products_registry` (applied automatically on startup):
- **`Products`:** unique key, status, settings and modules as JSON, launch date.
- **`ProductDomains`:** unique host, primary and redirect flags, check, TLS and connection status; deleted with their
  product.

### API changes

New under `/api/v1/products`:
- **Products:** `GET /`, `GET catalog`, `POST /`, `GET {key}`, `GET {key}/activity`, `PATCH {key}`,
  `POST {key}/status`, `DELETE {key}?confirm=`.
- **Domains:** `POST {key}/domains`, `PATCH {key}/domains/{id}`, `DELETE {key}/domains/{id}`,
  `POST {key}/domains/{id}/check`.
- **Resolution:** `GET resolve?host=` (anonymous).

Approval operations: `products.status` and `products.delete`. The TypeScript SDK has all of these as
`client.products.*`.

### Configuration

| Setting | Production default | Development |
|---|---|---|
| `Products:PlatformDomains` | diraco.com, diraco.ae | same |
| `Products:ReservedHosts` | api., auth., api.auth., admin., media. hosts | same |
| `Products:PortalTarget` | portal.diraco.com (the DNS target shown in the admin) | localhost:3002 |
| `Products:CheckScheme` / `CheckPort` | https / none | http / 3002 |
| `Products:AllowLocalHosts` | off (the API refuses to start with it on, or with http checks) | on |

### Tests

| Suite | Result (10 Dec 2026) |
|---|---|
| Unit tests (adds 61: host rules, IDN, status transitions, check results, TLS status, private address blocking, settings validation) | 213 passed |
| Integration tests, in-memory database (adds 6: create and validation, resolve, status flow and domain rules, delete, domain checks and background check, approval-gated publish, module switch) | 108 passed |
| Integration tests on PostgreSQL 16 | 108 passed |
| Portal unit tests (host normalising, cache, unknown hosts, registry failures, combined lookups, safe links, text) | 36 passed |
| Admin unit tests | 6 passed |
| Browser run, desktop and iPhone size | See below |

**Browser run:**
- **In the admin:**
  - Created "DIRACO Insurance" with `insure.localhost`; "Check now" showed it connected.
  - Added `www.insure.localhost`, which redirects.
  - Turned on the pages module with the DIRACO website and put the product live.
- **In the portal:**
  - Served the product at `insure.localhost:3002`, desktop and phone, menu included.
  - The www domain answered 308 to the primary.
  - A host with no live product answered 404.
  - Maintenance answered 503 with the standard message, and ending maintenance restored the site.
  - A missing page answered 404.
- No sideways scrolling in the portal or the product pages of the admin on a phone.

### Known limits

- **Changes reach the portal within 30 seconds**, because of the portal's cache. Taking a product offline is therefore
  not instant.
- **Themes and templates:** every product uses the house style until phase 5.
- **Sign-in:** the portal has none yet; phase 3 adds it through auth.diraco.com.
- **Content module:** the only module so far. Insurance and car finance modules come in phase 7.
- **Hosting:** the portal isn't hosted anywhere. Production needs a Node host and TLS for every product domain, with
  `HOST_HEADER` and `PROTOCOL_HEADER` set behind the proxy.

### Next

Phases 3–4:
- **Identity:** link the platform's users to central identities at auth.diraco.com, sign in to products with
  authorization code and PKCE, product sessions with refresh rotation, and central logout.
- **Memberships:** per-product membership and permissions.
- **From the platform roadmap:** user suspension, sessions and devices, sign-in history and data export.
