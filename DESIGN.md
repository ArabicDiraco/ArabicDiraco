# Arabic Diraco — website style (the house style)

**This is the style of the website. Do not go back to the old style.**
The old look (dark-blue `#0E2A3F` buttons, 4px corners, outlined grey
inputs, boxes with grey borders, blue-tinted shadows) is retired. Any
change to the web app (`apps/web`) must follow this page. If a request seems
to need something else, ask the owner first. Don't quietly restore old values.

Look and feel: clean, tight and neutral, like a modern dashboard. Near-black
ink on white, light-grey filled controls, pill tabs, white cards with a soft
shadow, generous but consistent rounding. There is one look, a light one: the
old dark theme changed only a few colours and is gone.

The brand kit (`ArabicDiraco/ArabicDiraco.kitpack`) still governs the
**logo, logo colours and fonts**. Its "Diraco Navy" is for the logo and
print, not for website buttons or text.

## Where it lives

All tokens and shared classes are in `apps/web/src/app.css`. Use the
tokens. Don't hard-code colours, radii or shadows in components.

| Token | Value | Use |
|---|---|---|
| `--ad-navy` / `--ad-ink` | `#121417` | Headings, primary text, primary buttons, active tab/chip |
| `--ad-text` | `#1d2026` | Body text |
| `--ad-muted` | `#6b7079` | Secondary text, labels |
| `--ad-fill` | `#f4f4f6` | Input fields, secondary buttons, inactive chips/tabs |
| `--ad-fill-hover` | `#ebebef` | Hover on filled controls |
| `--ad-band` | `#f5f5f7` | Grey sections and panels |
| `--ad-line` | `#ebecef` | Dividers (use sparingly) |
| `--ad-card-line` | `#eeeef1` | Hairline around white cards |
| `--ad-palm` | `#4d74a4` | Links and small accents only (not buttons) |
| `--shadow-md` | `0 1px 2px rgba(16,18,24,.04), 0 8px 24px rgba(16,18,24,.06)` | Cards |
| `--shadow-lg` | `0 2px 4px rgba(16,18,24,.04), 0 16px 40px rgba(16,18,24,.09)` | Card hover, floating panels |
| `--radius-sm/md/lg/xl` | `6 / 10 / 14 / 18px` | Corners. **Never 4px.** |

| `--sky` | blue `#e2eefb`, lavender `#eeecf9`, peach `#feeee6` | The soft sky of the iPhone app, see below |
| `--pay-navy` / `--pay-card` / `--pay-text` | `#0b1d2c` / `#12314a` / `#a9b8c6` | One Diraco Pay panel, as in the app. Not for ordinary buttons or text |

Shadows and greys are neutral. Never blue-tinted (`rgba(14, 42, 63, …)` is the old style).

## Components

- **Primary button** (`.ad-btn`): `--ad-ink` background, white text, 12px corners, no shadow, hover `#2a2e35`.
- **Secondary button** (`.ad-btn--outline`): `--ad-fill` background, no border, ink text.
- **Inputs** (`.ad-input`, search): `--ad-fill` background, no visible border, 12px corners; on focus white with a soft `#cfd1d6` border and a 4px `rgba(18,20,23,.06)` ring.
- **Chips and tabs** (`.ad-chip`, `.mk-tabs`, news categories): pill (`999px`), `--ad-fill`; active one is `--ad-ink` with white text. On a phone the row (`.ad-chips`) scrolls sideways and brings the active one into view by itself.
- **Links in a sentence** are underlined: colour alone is not enough for everybody. Links on their own (lists, cards, buttons) are not.
- **Pictures** get a `size` in `CoverArt` (about twice their width on the page), so that a phone doesn't fetch a poster for a stamp.
- **Cards** (`.ad-card`): white, 16px corners, `--ad-card-line` hairline, `--shadow-md`; hover raises to `--shadow-lg`. No coloured hover borders.
- **Tables** (`.mk-table`): rows separated by a 1px **dashed** `--ad-line`; numbers use tabular figures.
  On a phone a table keeps the name, one or two numbers and the star; the rest goes in small letters under them. Nothing scrolls sideways
  or falls off at 320px (`AssetTable.svelte`).
- **Small labels** (`.mk-tag`): a grey pill next to a name. "Practice" is always there when a price is made up.
- **Back links** (`.ad-back`): one word that says where it goes ("Markets"). The arrow comes from the CSS.
- **Labels/kickers** (`.ad-kicker`): 11px, semibold, uppercase, `letter-spacing: .06em`, `--ad-muted`.
- **Bottom navigation** (`MobileNav.svelte`): a floating glass pill like iOS 26. See-through white, `blur(20px) saturate(180%)`, a light inner edge, and a soft grey pill behind the page you are on. Glass is for this bar only, not for cards or panels. The iPhone app uses Apple's own glass tab bar.
- **Headings**: Plus Jakarta Sans, `letter-spacing: -0.015em`.
- **Alerts**: 12px corners, tinted background, no thick left border.

## The sky

The first page of each section has the sky of the iPhone app, a little lighter: the three colours of the wing in the logo, full
behind the bar at the top and gone below the title. The layout sets the class `has-sky` for the pages in `skyRoutes`
(`src/routes/+layout.svelte`); the colours are in `app.css`. Add a new section's first page to that list.

- Not on stories, the pages of one stock, station or book, forms, messages or HomeNet, which has its own colours.
- The colours drift very slowly, one way in a minute and then back. Not for people who ask for less motion. Nothing else on the page moves by itself.
- The very top edge is plain lavender (`--sky-top`) and the three colours fade in below it, so that a phone's strip behind the
  clock joins the page without a line.
- The bar at the top turns white with its hairline as soon as someone scrolls.
- No grey title band or grey hero on top of it. Buttons, cards and tabs stay as they are above.
- Small grey text gets a little darker there, so it stays readable. It is off for people who ask for more contrast.

## Stickers

The site has its own sticker pack instead of stock photos and generic icon tiles. The
main character is a small winged messenger in a ghutra and agal, after the figure in the logo.

- Show one with `<Sticker name="radio" size="4.5rem" />` (`$components/common/Sticker.svelte`). Names and labels are in `src/lib/stickers.ts`, all of them are on `/stickers`.
- Drawings are written by `node scripts/build-stickers.mjs` (in `apps/web`). Change the script, never the files in `static/stickers`. The group "Made with Diraco" comes from `apps/ios/stickers`. Ink outline 4 wide on a 128 sheet, flat colours, no gradients; the script adds the white die-cut edge.
- The sticker colours (date red, gold, leaf green, …) belong to the drawings. Don't use them for buttons, text or backgrounds.
- Where they go: links to a section, empty pages (`EmptyState`), errors (`ErrorState`), chat. One per item, on white or `--ad-band`, no box or circle around it. Not inside news stories, prices, orders or banking forms.
- HomeNet pages keep their own pack (`$components/homenet/Sticker.svelte`).

## The card people make

`/Banking/card` is the one page of the website with a 3D picture. The card, its designs and its backgrounds are in
`packages/card-studio`; Diraco Pay uses the same maker (`/dashboard/card/design`), and the iPhone app opens the website's.

- Silk, glass, dunes, colour gradients and the rainbow edge belong to the card and the picture around it. Not for buttons, panels or
  other pages. The colours someone chooses are theirs, so they are not tokens.
- The card swings once when it appears, so that people see it can turn. After that it moves only under a finger, with Play, or when
  something about it changes. For people who ask for less motion it only follows their finger.
- On the card stands our wordmark in white, or the full logo on a light card. Never the logo of a card network or a bank, and never a
  card number: it is a design, and its back says so.
- In Diraco Pay the design belongs to a card of the bank. The name is the one the bank prints. The last four digits and the date stand
  on the card pages there, and never in the maker, so they are never on a picture or a video that people share.
- A sticker is on it when someone puts one there.
- The page around it stays as above: white, grey-filled controls, one near-black button. On a phone the picture runs from edge to edge
  and stays in sight while someone changes the card.

## The person's picture

Round, always (`$components/profile/ProfilePicture.svelte`). In the bar at the top it stands next to "Saved", for everybody, and a
click opens `/profile`. It is a photo, one of our drawings, or the plain drawing everybody starts with; without an account it stays
on the device. A red dot means unread messages. No menu hangs from it: everything that was in one is on the profile.

## Words

- Say what is on the page, in plain words: "Music and recordings to play while you browse."
- No filler such as "immersive", "curated", "seamless", "high-fidelity" or "ecosystem".
- Never show made-up stories, numbers or a "live" badge when there is nothing live. Use an empty state.

## Mobile (≤ 640px)

- Page gutter is `1.25rem` (20px). Text, cards and controls start on that line.
- Large cards and big pictures run **edge to edge** (`margin-inline: -1.25rem`) with **square corners**, and their content keeps the 20px text line (`padding-inline: 1.25rem`). Examples: meeting cards and meeting page cover/registration, news cover stories, home featured program, radio on-air card, featured podcast, the Luma registration form.
- Small thumbnails and horizontal swipe rows keep their own rounded cards.
- No popups or dialogs for flows that can live on the page (e.g. Luma registration is inline).

## Checklist before you push a UI change

1. Only tokens from `app.css`, no new hex colours, no `4px` radius, no blue-tinted shadows.
2. Primary actions are near-black, secondary actions are grey-filled.
3. Check on an iPhone-sized viewport (390px): content on the 20px line, big cards full width, no sideways scroll.
