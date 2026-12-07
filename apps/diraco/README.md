# DIRACO corporate website (`apps/diraco`)

Public website of DIRACO, an international holding and investment group. It is built on the existing W1 platform:

```
W1 .NET API (content)  ->  SvelteKit (structure)  ->  app.css (presentation)
        ^
Nuxt admin (apps/admin) — editors manage the content under Websites > DIRACO Website
```

Every page, text, link and setting on this site comes from the W1 CMS. Nothing editorial is hardcoded.

## Content model (W1 API, `api/v1/sites/{key}`)

| What | Where in the admin | Public route |
|---|---|---|
| Global settings: name, logo, contact details, navigation, footer, legal notice, default SEO | Websites > DIRACO Website > Global settings | every page |
| Pages built from blocks (text, text with image, cards, collection list, notice, call to action, enquiry types, company contact details) | Pages | `/` (slug `home`), `/{slug}` e.g. `/about`, `/corporate/governance` |
| Business divisions | Collections > Business divisions | `/businesses/{slug}` |
| Investment portfolio, subsidiaries, leadership profiles, strategic partners, global presence | Collections | shown through collection blocks on pages |
| News & announcements | Collections > News & announcements | `/news/{slug}` |

Also: `/sitemap.xml` and `/robots.txt` are generated from the published content.

The API creates the starting content the first time it runs against a database without it (`DiracoSiteSeeder`). It describes the group and its three businesses only: **no portfolio companies, subsidiaries, people, licences, locations, contact details or figures are invented**. Editors add those in the CMS.

On existing PostgreSQL databases the three new tables (`Sites`, `SitePages`, `SiteEntries`) are added at startup by `SiteContentBootstrap` (`CREATE TABLE IF NOT EXISTS`); nothing else is changed.

## Run locally

```bash
pnpm install
pnpm -C packages/w1-sdk-typescript run build
cp apps/diraco/.env.example apps/diraco/.env   # point PUBLIC_W1_API_URL at the API
pnpm -C apps/diraco dev                        # http://localhost:3002
```

Or with Docker: `docker compose up diraco`.

## Style

Same house style as `apps/web` and ArabicDiraco.auth: white navbar with a 3px palm underline, grey title band, white sections separated by 1px lines, grey footer. Plus Jakarta Sans for headings and buttons, Inter for body text. Detail pages use a white framed box inside the title band. On phones, card rows become one swipeable row and the navigation scrolls sideways under the logo.

Screenshots: `docs/screenshots/diraco/`.
