# "Made with Claude" stickers

30 stickers in six packs, for **More → Stickers** in the app. They share one mark, the text cursor. Everything else differs.

- `designs.mjs`: the drawings. `cut` is the outer shape, `art` the picture. `kit.mjs`: drawing helpers.
- `svg/`: the finished vectors, with the lettering as outlines.
- `npm install && npm run build` draws `svg/` and the app's pictures again. `node sheets.mjs <folder>` makes the overview sheets. Both need Playwright with Chromium.

The fonts are open fonts from Google Fonts, downloaded by npm and not kept here. "Claude" is a name of Anthropic: check
its brand rules, or ask, before the stickers go into the App Store or are sold.
