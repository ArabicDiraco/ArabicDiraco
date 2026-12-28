#!/bin/bash
# Takes the real screenshots for the website's /app page. Run on a Mac with Xcode:
#   apps/ios/screenshots.sh                                   the newest iPhone simulator
#   apps/ios/screenshots.sh "iPhone 17 Pro"                   a simulator of your choice
#   SITE=https://example.com apps/ios/screenshots.sh          content from another address
# The website must be running with the app's /api/app routes, or the screens have nothing to show.
set -euo pipefail
cd "$(dirname "$0")"

SCREENS="news markets stock more story coin stickers pay"
OUT="../web/src/lib/app-screens/real"
BUNDLE="com.diraco.app"
BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT
SITE="${SITE:-$(/usr/libexec/PlistBuddy -c 'Print :SiteURL' Info.plist)}"
SITE="${SITE%/}"

if ! curl -fsS -m 20 -o /dev/null "$SITE/api/app/news"; then
  echo "$SITE doesn't answer the app yet. Deploy the website first, or set SITE to an address that does." >&2
  exit 1
fi

find_phone() {
  xcrun simctl list devices available | grep -E '^ +iPhone' | { [ -n "${1:-}" ] && grep -F "    $1 (" || cat; } |
    tail -1 | grep -oE '[0-9A-F]{8}-[0-9A-F-]{27}' || true
}
PHONE="$(find_phone "${1:-}")"
[ -n "$PHONE" ] || { echo "No such iPhone simulator. Install one in Xcode > Settings > Components." >&2; exit 1; }

echo "Building the app…"
xcodebuild -project ArabicDiraco.xcodeproj -scheme ArabicDiraco -configuration Debug \
  -destination "id=$PHONE" -derivedDataPath "$BUILD" -quiet build
APP="$BUILD/Build/Products/Debug-iphonesimulator/ArabicDiraco.app"
# Only the copy in the simulator uses the other address.
/usr/libexec/PlistBuddy -c "Set :SiteURL $SITE" "$APP/Info.plist"
codesign --force --sign - "$APP"

xcrun simctl bootstatus "$PHONE" -b >/dev/null
xcrun simctl status_bar "$PHONE" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
xcrun simctl install "$PHONE" "$APP"

mkdir -p "$OUT"
for screen in $SCREENS; do
  xcrun simctl launch --terminate-running-process "$PHONE" "$BUNDLE" -shot "$screen" >/dev/null
  # Stocks come from a service that allows a few requests a minute, so these wait longer.
  case $screen in markets | stock | coin) sleep 20 ;; *) sleep 10 ;; esac
  xcrun simctl io "$PHONE" screenshot --type=png "$BUILD/$screen.png" 2>/dev/null
  sips --resampleWidth 786 -s format jpeg -s formatOptions 85 "$BUILD/$screen.png" --out "$OUT/$screen.jpg" >/dev/null
  echo "  $screen"
done
xcrun simctl status_bar "$PHONE" clear
echo "Done. Look at the pictures in apps/web/src/lib/app-screens/real, then commit them and deploy the website."
