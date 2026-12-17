# Websites and domains

One API, one admin, two public websites.

| Address | What | Code |
|---|---|---|
| **arabicdiraco.com** (and www) | The main site: publishing, invest, blog, and the DIRACO corporate pages (`/corporate`, `/invest`) | `apps/web` (this repository) |
| **admin.arabicdiraco.com** | The main admin for everything: content, websites, users, banking operations and the **Diraco Pay** section (DIRO operations, Live Chat, Diraco Pay website texts) | `apps/admin` (this repository) |
| **api.diraco.com** | The ArabicDiraco API: content, banking, DIRO, Diraco Pay receipts, Live Chat, website texts | `src/ArabicDiraco.Api` (this repository) |
| **diraco.com** and **diraco.ae** | Diraco Pay: the banking website, paying DIRACO invoices, help and blog | repository ArabicDiraco/DiracoPay |

`apps/diraco` (the old stand-alone corporate site) is no longer hosted on its own: its pages are part of arabicdiraco.com (`apps/web`). The code stays in the repository for reference until it is removed.

## Settings per server (names only)

**API** (`src/ArabicDiraco.Api`)

- `App__AllowedOrigins`: the browser origins above; the production default in `appsettings.Production.json` already lists diraco.com, diraco.ae, arabicdiraco.com and admin.arabicdiraco.com (with www).
- `DiracoPay__ServiceKey`: the shared key with the Diraco Pay website (at least 32 characters). It also lets that website register its texts.
- `LiveChat__SdkKey` (optional): a first `dlive_pk_…` key for the apps; more keys are made in the admin.
- `SiteTexts__ServiceKeys__<site>` (optional): a key per other website that should register editable texts.

**Admin** (`apps/admin`): `NUXT_PUBLIC_ARABICDIRACO_API_URL` = `https://api.diraco.com`.

**Diraco Pay** (repository ArabicDiraco/DiracoPay): `PUBLIC_SITE_URL` = `https://diraco.com`, `PUBLIC_SITE_ALIASES` = `https://diraco.ae`, `DIRACO_PAY_API_URL` = `https://api.diraco.com`, `DIRACO_PAY_API_KEY` (same value as the API's `DiracoPay__ServiceKey`), `ADMIN_URL` = `https://admin.arabicdiraco.com`, plus its AUTHENTIC keys (see its `.env.example`). Register both `https://diraco.com/authentic/return` and `https://diraco.ae/authentic/return` on the AUTHENTIC client `diraco-pay`.
