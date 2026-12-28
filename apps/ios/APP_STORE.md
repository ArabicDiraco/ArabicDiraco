# To the App Store

Written on 23 December 2026, with Apple's App Review Guidelines of 16 October 2026. Apple changes them; read them again before you send the app in.

## What is in which version

`Release` (what goes to Apple) sets `APP_STORE`. `Debug` (Run in Xcode, on your own iPhone) has everything. The switch is `AppStoreVersion.swift`.

| Left out of the App Store version | Why | Comes back when |
|---|---|---|
| Crypto wallet, swap, lend and earn | Only test coins, and Apple only takes wallets from an **organization's** developer account (2.2, 3.1.5) | The list "Before real money" in `README.md` is done. Then remove the `#if !APP_STORE` lines, and answer the encryption question again |
| Bank accounts, cards and payment links | Diraco Pay only has test money. A test version belongs in TestFlight (2.2) | Diraco Pay works with real money and a licence. Then remove `!AppStoreVersion.isOn` in `PayView.swift` (two places), and add "Financial info" to the privacy answers and `PrivacyInfo.xcprivacy` |
| Diraco Pay page and the Diro shortcut | A page about an app nobody can install yet (2.1) | You fill in the App Store address in the admin (**Websites → iPhone app**) |
| Messages | Chat needs reporting and blocking (1.2) | The website's chat has both |

To show the bank and wallet to testers, archive with `SWIFT_ACTIVE_COMPILATION_CONDITIONS=` (empty) and use TestFlight.

## Before you send it in

1. **Website live.** On 23 December `/api/app/*`, `/privacy`, `/support` and `/app` on arabicdiraco.netlify.app all answered 404. Until this branch is deployed the app has no data, and Apple turns it down (2.1).
2. **Server live**, with `SESSION_SECRET`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and the login keys set on the website (`apps/web/.env.example`).
3. **Apple Developer account** of the organization. Choose your team in Xcode under Signing & Capabilities. Check that `com.diraco.app` is free.
4. **Try every screen on a real iPhone**, in English and Arabic, light and dark. Nobody has done this yet.
5. **A login for Apple.** Reviewers can't use AUTHENTIC without its app. Give them a DIRACO account that works, or switch login off in the admin for the first version.
6. **Rights.** You need permission for the radio and TV streams, the publishers' headlines and pictures, and company logos (5.2).
7. **Xcode 26** or newer: Apple no longer takes uploads from older ones.
8. Pictures of the real app: `screenshots.sh`. Drawings are not allowed (2.3.3).

## What to fill in at App Store Connect

- **Privacy policy:** `https://arabicdiraco.netlify.app/privacy`. **Support:** `https://arabicdiraco.netlify.app/support`.
- **Category:** News. **Encryption:** only standard encryption, already answered in `Info.plist`.
- **Privacy answers**, all linked to the person, only to make the app work, no tracking: name, email address, user ID, other user content (saved stories and watchlist). The same as `PrivacyInfo.xcprivacy`.
- **Age:** answer yes to unrestricted web access if Apple asks; stories open at the publisher.

**Name:** Arabic Diraco. **Subtitle:** News, radio and markets · أخبار وراديو وأسواق

**Description (English)**

> The Arab world and beyond, in one calm app. Read the news in English and Arabic, listen to live radio and podcasts, and
> follow stocks and coins with their charts. Save stories to read later. Send Diraco's own stickers.
> Prices are for information and are not advice.

**Description (Arabic)** (have a native speaker read it)

> العالم العربي وما حوله في تطبيق هادئ واحد. اقرأ الأخبار بالعربية والإنجليزية، واستمع إلى الراديو المباشر والبودكاست، وتابع الأسهم
> والعملات مع رسومها البيانية. احفظ القصص لتقرأها لاحقًا، وأرسل ملصقات درعكو الخاصة. الأسعار للمعلومات فقط وليست نصيحة.

**Notes for the reviewer**

> No login is needed to read, listen or see prices. To try saved stories and the watchlist on an account: tap the picture at
> the top right, then Log in, with [email] and [password]. Delete account is on the same screen after you log in. The app is
> set up from our own server (order of sections and tiles, a message, colours). It doesn't download code.

## Build without a Mac

`.github/workflows/ios-build.yml` builds both versions on GitHub. With the four signing secrets named in that file it also makes a
signed app. This repository is private, so macOS minutes cost money and GitHub billing must work.
