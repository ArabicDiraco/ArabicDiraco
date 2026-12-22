# Arabic Diraco for iPhone

A native SwiftUI app: news, radio and podcasts, market prices, saved stories and the Diraco stickers.
White and simple, with the colours, fonts and logo of the website (`/DESIGN.md`).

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
- The last news, radio and market lists are kept on the phone and shown when it is offline.
- Saved stories stay on the phone. They are not linked to a Diraco account.
- TV, books, messages, banking, HomeNet and meetings open on the website, where people sign in.

Installed apps can't be updated at once, so never rename or remove a field in `appFeed.ts`; only add.

The app icon, logo and stickers are PNG copies of the website's SVG files.
