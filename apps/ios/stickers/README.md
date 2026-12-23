# "Made with Diraco" stickers

18 stickers about money, crypto, the markets and the news, for **More → Stickers** in the app and `/stickers` on the website.

- `designs.mjs`: the drawings. `cut` is the outer shape, `art` the picture. `kit.mjs`: drawing helpers. `mark.mjs`: the logo's mark.
- `svg/`: the finished vectors, with the lettering as outlines.
- `npm install && npm run build` draws `svg/`, the app's pictures and the website's copies again. `node sheets.mjs <folder>` makes a sheet with all of them. Both need Playwright with Chromium.
- A new sticker also needs its name in `StickersView.swift` and in `apps/web/src/lib/stickers.ts`.

The fonts are open fonts from Google Fonts, downloaded by npm and not kept here.
