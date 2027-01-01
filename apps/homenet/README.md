# HomeNet (`homenet.ae`)

The site of HomeNet, by Arabic Diraco. It also gives the phone app (`mobile`) its content. Going online: [docs/go-live.md](../../docs/go-live.md).

## Development

```bash
pnpm -C apps/homenet dev
```

Runs on `http://localhost:3005`. Homes, advisors, news, requests and settings are in HomeNet's own database (`.data/homenet.db`) and are managed in `apps/admin`.

## Admin

Admin → HomeNet edits the homes, advisors, news, viewing requests, banner, colours, logo, menu, cards, the phone app and every text, in English and Arabic.

Only an active Admin or SuperAdmin gets in. Admin sends the person's access token, and HomeNet asks the Arabic Diraco API (`/api/v1/auth/me`) whose it is, at most once a minute (`src/lib/server/adminAccess.ts`). Without an answer the door stays closed. A new route under `/api/homenet` is closed until it is added to the public list in that file.

| Variable | App | Purpose |
| --- | --- | --- |
| `INTERNAL_ARABICDIRACO_API_URL` | HomeNet | Where HomeNet checks administrators |
| `HOMENET_API_URL` | Admin | Address of HomeNet for the Admin server (default `http://localhost:3005`) |
| `NUXT_PUBLIC_HOMENET_URL` | Admin | Address of HomeNet for the browser, for photos and links |

## Example content and real figures

A new database starts with made-up homes and advisors, marked "Example" on the site. Admin → HomeNet → Properties removes them all with one button. It also starts with four guides about buying, renting, real adverts and the Golden Visa (`src/lib/server/guides.ts`), which are real and stay.

`/market`, and the pages of apartments in 26 areas, show real prices, rents and yields. They are a copy in `src/lib/server/dubaiMarket.ts`, up to November 2026, and do not update by themselves. Sources and licences are in [THIRD-PARTY.md](THIRD-PARTY.md).

## Languages

Every page exists in English (`/en`) and Arabic (`/ar`, right to left). Addresses without a language go to the visitor's last choice, or else their browser language. The language links are in the footer.

- Interface texts: `$t('English text')`, with the Arabic in `src/lib/i18n/ar.ts` and `src/lib/i18n/ar/account.ts`.
- Arabic for the starting listings, advisors and news: `src/lib/server/contentAr.ts`. Content added in Admin has its own Arabic fields; without them the English is shown.

## Member accounts

Members sign in with AUTHENTIC on `/login`. AUTHENTIC has to know the return address, `https://homenet.ae/authentic/return`. The sign-in is kept in a locked cookie of HomeNet itself.

Members get `/account`: saved homes and searches, their own listings (`/submit`), viewing requests, chat with blocking, a buyer, seller or agent profile, and a home page in their own style. Agent pages are public after approval in Admin → HomeNet → Agents. Everything is stored in the HomeNet database (`src/lib/server/accountStore.ts`).

| Variable | Purpose |
| --- | --- |
| `AUTHENTIC_CLIENT_ID`, `AUTHENTIC_CLIENT_SECRET` | The keys of AUTHENTIC; without them nobody can sign in |
| `SESSION_SECRET` | Locks the sign-in cookie, at least 32 characters; a new value signs everyone out |
| `PUBLIC_SITE_URL` and `ORIGIN` | The address of the site, `https://homenet.ae` |
| `MAIL_HOST`, `MAIL_USER`, `MAIL_PASSWORD` | Mail server and mailbox for an email to HomeNet when something waits in Admin (`src/lib/server/waitingMail.ts`); empty = no emails. Also `MAIL_PORT` (587), `MAIL_FROM`, `MAIL_TO` and `ADMIN_URL` for the links in it |
| `HOMENET_UPLOAD_DIR` | Folder for member photos (default `.data/uploads`); keep it on a permanent disk |
| `BODY_SIZE_LIMIT` | Largest request in production; `42M` leaves room for 8 photos (set in the Dockerfile) |

## Countries

Admin → System → Geo decides which countries see the site and who may place a home (`packages/geo-guard`). The country comes from a table of internet addresses that is part of the site; every new build takes the newest one. Behind another web server than the one in `deploy/Caddyfile`, set `ADDRESS_HEADER` to the header with the address of the visitor, and let that web server remove headers such as `cf-ipcountry` that visitors send themselves.
