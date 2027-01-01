import ar from '$lib/i18n/ar.json';
import type { Lang } from '$lib/i18n/paths';
import { regionName } from '$lib/region';

const TITLE = 'Telebey isn’t available in {country}';
const TEXT = 'We’re sorry. We can’t offer our service where you are now.';
const NO_ORDERS = 'You can’t order or switch on a SIM from {country} yet.';

const say = (text: string, country: string, lang: Lang) =>
  (lang === 'ar' ? ((ar as Record<string, string>)[text] ?? text) : text).replace('{country}', regionName(country, lang));

/** The same news for the app and for buttons on the site. */
export const closedMessage = (country: string, lang: Lang, wholeSite: boolean) => say(wholeSite ? TITLE : NO_ORDERS, country, lang);

const inArabic = (text: string) => (ar as Record<string, string>)[text] ?? text;
const html = (text: string) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

/** For countries where the whole site is closed. */
export function closedPage(country: string): string {
  const part = (lang: Lang) => section(lang, say(TITLE, country, lang), `<p>${html(say(TEXT, country, lang))}</p>`);
  return page(say(TITLE, country, 'en'), part('en') + part('ar'));
}

/** What a visitor sees when the firewall stops them. */
export function stopPage(text: string, signIn: boolean): string {
  const title = 'Hold on a moment';
  const link = (lang: Lang, label: string) => (signIn ? `<p><a href="/${lang}/login">${html(label)}</a></p>` : '');
  return page(
    title,
    section('en', title, `<p>${html(text)}</p>${link('en', 'Sign in')}`) +
      section('ar', inArabic(title), `<p>${html(inArabic(text))}</p>${link('ar', inArabic('Sign in'))}`)
  );
}

const section = (lang: Lang, title: string, body: string) => `<section lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><h1>${html(title)}</h1>${body}</section>`;

/** It stands alone, because nothing else of the site may load there. */
const page = (title: string, body: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>${html(title)}</title>
<style>
@font-face { font-family: Gabarito; src: url(/fonts/Gabarito-basic.woff2) format('woff2'); font-weight: 400 900; }
@font-face { font-family: 'Telebey Arabic'; src: url(/fonts/TelebeyArabic-600.woff2) format('woff2'); font-weight: 600; unicode-range: U+060C, U+061B, U+061F, U+0621-063A, U+0640-0652, U+0660-066C, U+0670; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #2296f3; color: #10203a; font: 500 1.15rem/1.5 Gabarito, 'Telebey Arabic', system-ui, sans-serif; }
main { width: min(100% - 3rem, 34rem); padding: 3rem 0; }
.logo { width: 150px; filter: brightness(0) invert(1); }
.bey { display: block; width: 190px; margin: 1.5rem 0 0.5rem; }
h1 { margin: 0; font-size: clamp(1.9rem, 6vw, 2.8rem); line-height: 1.1; text-wrap: balance; }
p { margin: 0.6rem 0 0; }
a { color: inherit; font-weight: 700; }
section + section { margin-top: 2.25rem; }
</style>
</head>
<body><main><img class="logo" src="/brand/telebey-logo.svg" alt="Telebey" /><img class="bey" src="/stickers/no-signal.svg" alt="" />${body}</main></body>
</html>`;
