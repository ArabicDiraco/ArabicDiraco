# HomeNet app

The HomeNet app for Android and iPhone, in English and Arabic, made with [Flutter](https://flutter.dev) 3.50.

It shows the homes, advisors, news and market figures of the HomeNet site and sends viewing and mortgage requests to it. Everything comes from one address, `GET /api/homenet/app?lang=en|ar`, and a copy is kept on the phone for when there is no connection. Colours, title, banner, cards and texts that are changed in Admin change in the app too.

Signing in, chat and placing a home open on the website. Saved homes are kept on the phone and are separate from the ones in an account.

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

`test/content` holds an answer of the site for the tests. Get a new one after changing the address above.

## Make the app for the stores

- Android: set your own signing key in `android/app/build.gradle.kts` (it still uses the debug key), then `flutter build appbundle`.
- iPhone: `flutter build ipa`, on a Mac with an Apple developer account.

The app id is `ae.homenet.app`. It cannot be changed after the first upload to a store.

## Where things are

- `lib/state.dart`: language, content, saved homes, prices and dates
- `lib/theme.dart`, `lib/widgets.dart`: the HomeNet look
- `lib/texts.dart`: Arabic texts by their English wording; a test fails when one is missing
- `assets/sky`: the Dubai banner of the site at four times of day
