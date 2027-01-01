# HomeNet app

The HomeNet app for Android and iPhone, in English and Arabic, made with [Flutter](https://flutter.dev) 3.50.

Everything of the site is in the app: homes, search, advisors, sellers, news, market figures, mortgage, help and contact, and for members signing in, chat, placing and changing homes, viewing requests, saved homes and searches, the profile and an own home page. The content comes from one address, `GET /api/homenet/app?lang=en|ar`, and a copy is kept on the phone for when there is no connection. Colours, title, banner, cards and texts that are changed in Admin change in the app too.

Members use the addresses under `/api/homenet/app/me` and `/api/homenet/app/submit`. Signing in goes through AUTHENTIC: the app opens it, asks `/authentic/status` until it is approved, and keeps the session in the locked storage of the phone. The site needs its AUTHENTIC keys for this. Homes saved by a guest stay on the phone and move to the account at the first sign-in. New chat messages are read while the app is open; there are no push notifications yet.

## Admin and the gate

Admin → HomeNet → Phone App decides what the app shows: parts on or off (map, 3D, messages, placing a home, advisors, mortgage, market, news, welcome pages), the welcome pages, a message on the home page, and an own look or that of the site. Texts are under Admin → HomeNet → Texts, also those that only the app has.

Every request of the app passes one gate on the site, `src/lib/server/appGate.ts`. Admin can close the app with a text of its own, or ask versions below a number to update. The app sends its number in `x-homenet-app`; keep `appBuild` in `lib/state.dart` the same as the number after the `+` in `pubspec.yaml`. That number gives no rights. The app asks for changes when it is opened and every five minutes.

After changing `lib/texts.dart`, run `python3 tool/app_texts.py`, so Admin knows the new texts.

## Run

```bash
flutter pub get
flutter run --dart-define=HOMENET_URL=http://10.0.2.2:3005   # Android emulator, HomeNet on your own computer
flutter run --dart-define=HOMENET_URL=http://localhost:3005  # iPhone simulator
flutter run                                                  # the live site, https://homenet.ae
```

## Check

```bash
flutter analyze
flutter test
```

`test/content` holds answers of the site for the tests. Get new ones after changing the addresses above.

## Make the app for the stores

- Android: set your own signing key in `android/app/build.gradle.kts` (it still uses the debug key), then `flutter build appbundle`.
- iPhone: `flutter build ipa`, on a Mac with an Apple developer account. Everything the stores ask is in [STORE.md](STORE.md).

The app id is `ae.homenet.app`. It cannot be changed after the first upload to a store.

## Where things are

- `lib/state.dart`: language, content, saved homes, prices and dates
- `lib/theme.dart`, `lib/widgets.dart`: the HomeNet look
- `lib/texts.dart`: Arabic texts by their English wording; a test fails when one is missing
- `lib/glass.dart`: the glass bar with the tabs
- `lib/map.dart`, `assets/map`: the map of Dubai, made with `tool/make_map.py` from Overture Maps and OpenStreetMap (© OpenStreetMap contributors, shown on the map)
- `lib/model3d.dart`: the home in 3D, an impression from the rooms and the size, not the real floor plan
- `lib/villa.dart`, `lib/screens/welcome.dart`: the villa and the welcome pages
- `lib/search.dart`: understands words such as "3BR villa under 5M" with fixed rules
- `lib/screens/gate.dart`: what is shown while Admin keeps the app closed
- `lib/motion.dart`: the sticker pack and what moves; everything stands still when the phone asks for less motion
- `lib/scene.dart`, `assets/scene`: the Dubai banner of the site in layers, at four times of day
- `assets/stickers`: HomeNet's own stickers. `<!--swing 48 16 9-->…<!--/-->` marks a part that moves: `swing x y degrees`, `pop x y scale`, `squash x y scale`, `bob x y` or `blink`
