# Design of the iPhone app

The app has its own design system, because a phone app is not a website. The website keeps `/DESIGN.md`; the two share the
logo, the stickers, the headline font and the calm black-on-white look. Everything here is in `ArabicDiraco/Theme.swift` and
`ArabicDiraco/Components.swift`. Use those names in a screen, never a loose colour or font size.

## Principles

- **Content first.** Text and pictures sit on the page itself. Separate with space, then with a hairline. A filled panel is only
  for a control, a picture that is loading, or Diraco Pay.
- **One heading, one main action.** A screen has one `PrimaryButton` at most.
- **Real data only.** Without data, show an `EmptyNote` with a sticker. Never a made-up price, balance or story.
- **Every button does something.** No decoration that looks like a control.

## Colour

Each colour has a light and a dark value and changes by itself.

| Name | For | Light | Dark |
|---|---|---|---|
| `paper` | the page | #FFFFFF | #0B0C0E |
| `ink` | headings, prices, icons | #121417 | #F2F3F5 |
| `bodyText` | long text | #23262C | #D6D9DE |
| `muted` | dates, labels, captions | #6B7079 | #9599A2 |
| `fill` | controls, pictures that load | #F4F4F6 | #1B1D21 |
| `line` | hairlines | #E6E7EB | #26292E |
| `palm` | section names, links | #4D74A4 | #8DB2DC |
| `up` / `down` | prices only, always with an arrow | #2E7D4F / #C62828 | #4FC58C / #FF7069 |

The page is white (`paper()`). The first screens of Listen, Markets, Saved and More, the account and the wallet have a soft sky at
the top (`sky()`): the blue, lavender and peach of the logo's wing, gone after 260 points. Never under a photo, and not with
Increase Contrast on. No other gradients.

The main button uses the colour set in the admin (`.tint`). In the dark a custom colour gets lighter by itself. Company logos
keep a light circle in the dark, as many of them are black.

## Type

`textStyle(_:)` sets font, tracking and line height together, and follows the reader's text size.

| Style | Font | Size |
|---|---|---|
| `display` | Jakarta ExtraBold | 36 |
| `title` | Jakarta ExtraBold | 28 |
| `section` | Jakarta ExtraBold | 21 |
| `row` / `label` / `eyebrow` | Jakarta SemiBold | 17 / 15 / 13 |
| `lead` / `text` / `meta` | San Francisco | 20 / 15 / 13 |
| `reading` | New York | 20 |

In Arabic the Jakarta styles become IBM Plex Sans Arabic Bold, with more line height and no tracking, and `reading` becomes San Francisco.

## Space, corners, icons

- Space: 4, 8, 12, 16, 24, 40 (`Space.xs` to `Space.xxl`). Content starts 20 from the edge (`gutter`).
- Corners: 8 small pictures, 12 buttons and large pictures, 18 panels (`Radius`). Circles for people, logos and play buttons.
- Icons: SF Symbols only, in the weight of the text beside them. Anything to tap is at least 44 × 44.
- Stickers are for services, empty screens and the sticker page. Never as a small icon in a list of news.

## Arabic

- The app follows the language of the iPhone; people can choose another one in More, Settings, Language. Texts are in
  `Localizable.xcstrings`. A name from the admin or the website is looked up there too (`.translated`).
- A story keeps its own direction: `.reads(title.isArabic)`. Use `leading` and `trailing`, never left and right.
- Charts, prices with a plus or minus, and the player's time run from left to right in both languages.

## Navigation

- The tab bar always looks the same: it never shrinks or hides while scrolling.
- The picture of the person stands at the top right of every tab, also when nobody is logged in.
- The logo stands on the page itself, never inside a round glass button (`LogoItem`).

## Motion and touch

- Short and with a reason: 0.15 to 0.3 seconds. Rows fade when pressed, buttons shrink a little.
- Loading shows a `Skeleton` in the shape of the content. It stands still with Reduce Motion on.
- Haptics: a selection tick for tabs, chart periods and sliding over a chart; a light tap for bookmark, star and play.

## Wallet

Ordinary app colours, not the navy of Diraco Pay: it is a different thing. `TestNote` stands on every screen with an amount, until
the wallet has real money. The total stands on top and the address small under it. With test coins it also says
that it is counted at the price of real ones. Amounts are never rounded up. `ConfirmView` is the last
look before Face ID, for every kind of transaction. Tokens that somebody added never get the logo of a known coin.

## Diraco Pay

Navy (`payNavy`) in light and dark, with the wing of the logo in its four colours. The drawn card has no number, name or
balance. The example screens always carry the note that names and amounts are made up. **Make your own card** opens the 3D card
maker of the website (`/Banking/card`) in the app's browser: one maker for the website, Diraco Pay and this app.
