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

## Try it on an iPhone without a Mac

1. On GitHub, open **Actions → iPhone app**, pick the newest green run and download **ArabicDiraco-test-ipa**. Unzip it: inside is `ArabicDiraco-test.ipa`.
2. Install it with [Sideloadly](https://sideloadly.io) or [AltStore](https://altstore.io), which sign it with your own Apple account.
   The file isn't signed, so an iPhone refuses it any other way.
3. On the iPhone, trust your account under **Settings → General → VPN & Device Management** and turn on **Privacy & Security → Developer Mode**.

With a free Apple account the app works for 7 days, then install it again. This is the App Store version, so without the test
wallet, the test bank and chat. The radio is in the **Listen** tab.

## How it gets its data

The app only calls the website's `/api/app/*` routes (`apps/web/src/routes/api/app`). The website talks to the
.NET API, which has the database and Redis. No key, password or Redis address is in the app.

- Diraco's own stories are read in the app. Outside stories open at the publisher.
- Podcast episodes without their own stream address need `PUBLIC_ARABICDIRACO_API_URL` (https) set on the website, or they can't be played.
- Outside stories have no reading time, because the app only gets their headline and summary.
- The last news, radio and market lists are kept on the phone and shown when it is offline.
- TV, books and meetings are screens of the app (`TVView.swift`, `BooksView.swift`, `MeetingsView.swift`). They need the
  website with `/api/app/tv`, `/api/app/books` and `/api/app/meetings`; until that is deployed they offer the web page.
  TV plays in YouTube's own player. Signing up for a meeting is on Luma.
- Audio, messages, creators and HomeNet open on the website, where people log in separately.
- The radio connects again by itself after a lost connection, another network or a phone call (`Player.swift`). A station
  that never answers is reported after a few tries.
- Stock charts come from Massive and coin charts from CoinGecko. Their free plans allow only a few requests a minute, so
  with many readers some charts are missing for a moment.

## Change the app without a new version

In the admin, open **Websites → iPhone app** (`/mobile-app`). Administrators set the tabs, news sections, tiles, switches,
top story, message, colour, maintenance and the oldest version that still works. The API keeps it (`src/ArabicDiraco.Application/MobileApp`),
the website passes it on at `/api/app/config`, and the app reads it each time it opens. Without an answer the app uses the
last settings it got, or the ones in `AppSettings.swift`. Keep those the same as `MobileAppRules.Default()`.

## Bank

**More → Diraco Pay** shows the person's own accounts, cards, activity and payment links once they log in. Only to look at: sending money,
card settings and new links open the **Diro** app (`diro://`). "Pay a link" takes a Diro link or code to that app, or to Diro's website
when the app isn't there. Diraco Pay is a sandbox with test money, and the screen says so. It has no loans; "Lend and earn" is the crypto wallet's.

The app asks `/api/app/bank` on the website, which asks the Diraco Pay backend with `DIRACO_PAY_API_URL` and `DIRACO_PAY_API_KEY` for a
token that can only read. Without those two the screen says the bank isn't connected. A person finds their account only when they
log in with the same DIRACO login as in Diro, or with AUTHENTIC when both sites use the same `AUTHENTIC_CLIENT_ID`.

Fill in the App Store address of Diro in the admin and the app offers to install it.

## Wallet

**More → Wallet**, the wallet icon in Markets, and **Swap** on the page of a coin the wallet can trade (not on stocks): a self-custody crypto wallet. **Test networks only.** The keys are on the
phone; Diraco's servers never see them and take no part in a transaction.

| | |
|---|---|
| Keys and signing | [Wallet Core](https://github.com/trustwallet/wallet-core) 4.6.15 by Trust Wallet (Apache 2.0), through the small package in `WalletEngine`. Xcode downloads it on the first build. 4.6.15 is the newest that Xcode 16.4 can read. Only `Engine.swift` uses it |
| Where the words are | The keychain of this iPhone (`Vault.swift`). Face ID, Touch ID or the passcode for every transaction. Never in iCloud or a backup |
| Networks | Ethereum, Base, Arbitrum, Polygon, BNB Chain (their test networks), and any ERC-20 token by its contract |
| Swap | Uniswap v3: Ethereum, Base and Arbitrum test networks |
| Earn | Aave v3: Arbitrum test network (USDC) |
| Not there yet | Bitcoin, Solana, TRON, other sites (WalletConnect), scanning a QR code, NFTs, staking, buying with a card, a list of what was received |

The networks and contracts in `Networks.swift` are the same as on the website (`apps/pay/src/lib/wallet/networks.ts`). Change both.
The admin can hide the wallet (**Websites → iPhone app**), but people who already have one keep it.

**Check it** without a Mac or a phone. This runs the app's own wallet code, with Wallet Core for Node, against a local chain with
the real Uniswap and Aave contracts:

```bash
(cd apps/pay/tools/wallet-defi && npm install); cd apps/ios/wallet-check && npm install && ./run.sh
```

It doesn't cover the screens, the keychain, Face ID and the iPhone build of Wallet Core: try those on a phone.

**Before real money** (`WalletRealMoney` in `Info.plist`; leave it off until all of this is done):

1. An independent security review of `ArabicDiraco/Wallet` and `WalletEngine`.
2. Legal advice for each country, by name on swaps and lending. See "Before mainnet" in `apps/pay/WALLET.md`.
3. Every screen tried on a phone with the public test networks.
4. Your own blockchain servers instead of the public ones, which limit how often they answer.
5. Apple's rules for crypto apps (App Review Guidelines, 3.1.5): wallets must come from a developer account of an organization,
   and swaps may need licences. Check the answer about encryption (`ITSAppUsesNonExemptEncryption`) again too.

An app that only has test coins can be turned down by Apple, so the App Store version leaves the wallet out. See `APP_STORE.md`: what
that version has, what to do before you send it in, and the texts for Apple.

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
secret that never leaves the app. The website needs `SESSION_SECRET` and the AUTHENTIC keys; without `SESSION_SECRET`
or any way to log in, the account screen says that logging in isn't available yet.

A token can't be ended from the website before its 30 days are over, other than by changing `SESSION_SECRET`, which logs everyone out.
It opens saved stories, the watchlist, the person's name and, to look at, their Diraco Pay accounts. Never messages, and it can't move money.
Limit it to a shorter time before Diraco Pay has real money.

**Delete account** on the account screen deletes everything the website keeps about the person (`deleteAccount.ts`) and ends older logins.

Installed apps can't be updated at once, so never rename or remove a field in `appFeed.ts`, `appMarkets.ts` or
`MobileAppModel.cs`; only add.

The app icon, logo, stickers and default user picture are PNG copies of the website's SVG files.
