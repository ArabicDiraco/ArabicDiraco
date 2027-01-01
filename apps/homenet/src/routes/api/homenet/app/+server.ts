import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { AREAS, BEDS, CITY, findArea, PERIOD, PRICE_INDEX, SOURCES } from '$lib/server/dubaiMarket';
import { listAgents, listNews, listProperties } from '$lib/server/homenetStore';
import { localizeAgent, localizeNews, localizeProperty } from '$lib/server/localize';
import { qrBits } from '$lib/server/qr';
import { currentAppSettings, currentSettings } from '$lib/server/settingsStore';
import { FAQS, TOPICS } from '$lib/help';
import { BANNERS, THEMES } from '$lib/homeStyle';
import { LEGAL } from '$lib/legal';
import { translate } from '$lib/i18n';
import { getPublicProfile } from '$lib/server/accountStore';
import { pickText } from '$lib/siteSettings';

/** Everything the phone app shows, in one language and in one request, so it can keep a copy for when it is offline. */
export const GET: RequestHandler = async ({ url }) => {
  const lang = url.searchParams.get('lang') === 'ar' ? 'ar' : 'en';
  const [properties, agents, news] = await Promise.all([listProperties({ status: 'active' }), listAgents(), listNews()]);
  const owners = [...new Set(properties.flatMap((p) => p.ownerId ?? []))];
  const sellers = (await Promise.all(owners.map(getPublicProfile))).flatMap((s) => s ?? []);
  const { cards, texts, ...site } = currentSettings();
  const app = currentAppSettings();
  const { style, colors, bannerImage, title } = app.ownLook ? app.look : site;
  const theme = style.theme === 'custom' ? colors : THEMES[style.theme];

  /** The app draws Dubai itself and has no copy of the neighbourhood drawing. */
  const drawn = style.banner === 'dubai' || style.banner === 'neighborhood';

  return json(
    {
      properties: properties.map((p) => {
        const { ar: _ar, agent: _agent, cityNames: _cities, review: _review, reviewNote: _note, ...item } = localizeProperty(p, lang);
        const area = p.category === 'apartment' ? findArea(p.neighborhood) : null;
        return { ...item, area: area && (lang === 'ar' ? area.ar : area.en), permitQr: p.permitUrl ? qrBits(p.permitUrl) : null };
      }),
      agents: agents.map((a) => {
        const { ar: _ar, ...item } = localizeAgent(a, lang);
        return item;
      }),
      news: news.map((n) => {
        const { ar: _ar, ...item } = localizeNews(n, lang);
        return item;
      }),
      // Phone numbers of members are only for people who signed in.
      sellers: sellers.map(({ phone: _phone, theme: _theme, ...item }) => item),
      help: {
        topics: TOPICS.map((x) => ({ key: x.key, title: translate(lang, x.title), text: translate(lang, x.desc) })),
        faqs: FAQS.map((x) => ({ topic: x.topic, q: translate(lang, x.q), a: translate(lang, x.a) }))
      },
      market: {
        areas: AREAS.map(({ en, ar, ...figures }) => ({ name: lang === 'ar' ? ar : en, ...figures })),
        beds: BEDS,
        city: CITY,
        period: PERIOD,
        index: PRICE_INDEX,
        sources: SOURCES
      },
      legal: LEGAL[lang],
      // What the app shows and hides, from Admin → HomeNet → Phone app.
      app: {
        notice: pickText(app.notice, lang),
        parts: app.parts,
        welcome: app.welcome
          .filter((p) => p.on)
          .map((p) => ({
            id: p.id,
            title: pickText(p.title, lang),
            text: pickText(p.text, lang),
            image: p.image
          }))
      },
      look: {
        panel: theme.panel,
        action: theme.action,
        title: pickText(title, lang),
        banner: drawn ? 'dubai' : style.banner === 'custom' ? bannerImage : BANNERS[style.banner].src,
        shortcuts: style.shortcuts,
        corners: style.corners,
        tab: style.tab,
        sections: style.sections,
        cards: cards
          .filter((c) => c.on)
          .map((c) => ({
            id: c.id,
            title: pickText(c.title, lang),
            text: pickText(c.text, lang),
            href: c.href,
            sticker: c.sticker,
            image: c.image
          })),
        texts: texts[lang]
      }
    },
    { headers: { 'cache-control': 'no-store' } }
  );
};
