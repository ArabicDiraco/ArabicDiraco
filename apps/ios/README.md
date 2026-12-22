# Arabic Diraco for iPhone

A native SwiftUI app: news, radio and podcasts, a page for every stock and coin, saved stories and the Diraco stickers.
In English and Arabic, light and dark. The design system is in `DESIGN.md`.

## Run it

You need a Mac with Xcode 26 for the glass tab bar, which shows on iOS 26 and later. Xcode 16 also builds the app, with
the older flat bar. The app runs on iOS 17 and later.

1. Open `apps/ios/ArabicDiraco.xcodeproj`.
2. Click the project, then **Signing & Capabilities**, and choose your team. The bundle ID is `com.diraco.app`; change it if it is taken.
3. Pick an iPhone and press Run.

The app reads `https://arabicdiraco.netlify.app`. `diraco.com` was a parked domain listed for sale in December 2026, so don't
point the app there until Diraco owns it. The website must be deployed with the `/api/app` routes first, or every tab says "Couldn't load this".
To try another server, change `SiteURL` in `Info.plist` (for the simulator and a local site: `http://localhost:3000`).

## How it gets its data

The app only calls the website's `/api/app/*` routes (`apps/web/src/routes/api/app`). The website talks to the
.NET API, which has the database and Redis. No key, password or Redis address is in the app.

- Diraco's own stories are read in the app. Outside stories open at the publisher.
- Podcast episodes without their own stream address need `PUBLIC_ARABICDIRACO_API_URL` (https) set on the website, or they can't be played.
- Outside stories have no reading time, because the app only gets their headline and summary.
- The last news, radio and market lists are kept on the phone and shown when it is offline.
- TV, books, messages, HomeNet and meetings open on the website, where people log in separately.
- Stock charts come from Massive and coin charts from CoinGecko. Their free plans allow only a few requests a minute, so
  with many readers some charts are missing for a moment.

## Change the app without a new version

In the admin, open **Websites → iPhone app** (`/mobile-app`). Administrators set the tabs, news sections, tiles, switches,
top story, message, colour, maintenance and the oldest version that still works. The API keeps it (`src/ArabicDiraco.Application/MobileApp`),
the website passes it on at `/api/app/config`, and the app reads it each time it opens. Without an answer the app uses the
last settings it got, or the ones in `AppSettings.swift`. Keep those the same as `MobileAppRules.Default()`.

**Diraco Pay** has a screen that explains it and one button, which opens the App Store. Fill in its App Store address in the
admin; until then the screen says "Coming soon". The example screens come from `/banking/app` on the website.

## Screenshots for the website

The website's `/app` page shows the app. Until there are real screenshots it shows drawings and says "Design preview".
On a Mac with Xcode, once the website is live:

```bash
apps/ios/screenshots.sh
```

This builds the app, opens eight screens in the iPhone simulator with real content and saves them in
`apps/web/src/lib/app-screens/real`. The page uses them from the next deploy, and the "Design preview" note goes away
when all eight are there.

## Login

The app opens the website's `/app-login` in the system's login window. After the person agrees, the website sends a code to
the app, which trades it at `/api/app/session` for a token that lasts 30 days, kept in the keychain. The code works only with a
secret that never leaves the app. The website needs `SESSION_SECRET` and the AUTHENTIC keys; without `SESSION_SECRET` the app hides the login.

A token can't be ended from the website before its 30 days are over, other than by changing `SESSION_SECRET`, which logs everyone out.
It opens only saved stories, the watchlist and the person's name, never messages or money.

Installed apps can't be updated at once, so never rename or remove a field in `appFeed.ts`, `appMarkets.ts` or
`MobileAppModel.cs`; only add.

The app icon, logo, stickers and default user picture are PNG copies of the website's SVG files.
