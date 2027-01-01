import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listAgents, listNews, listProperties } from '$lib/server/homenetStore';
import { formatPrice } from '$lib/types';
import { countOf, isLang, normalizeSearch, translate, type Lang } from '$lib/i18n';
import { localizeAgent, localizeNews, localizeProperty } from '$lib/server/localize';
import { ANYTHING, fits, understood } from '$lib/search';

export interface SmartSearchPayload {
  query: string;
  districts: { name: string; count: number; href: string }[];
  properties: {
    id: string;
    title: string;
    subtitle: string;
    priceLabel: string;
    purpose: 'buy' | 'rent';
    image: string;
    href: string;
  }[];
  advisors: {
    id: string;
    name: string;
    role: string;
    avatarUrl: string;
    href: string;
  }[];
  pages: { title: string; subtitle: string; href: string }[];
  news: { id: string; title: string; category: string; href: string }[];
}

const STATIC_PAGES = [
  {
    title: 'Dubai Mortgage Calculator',
    subtitle: 'Calculate AED monthly payments & DLD fees',
    href: '/mortgage',
    keywords: 'mortgage loan calculator aed down payment interest rate pre approval dld'
  },
  {
    title: 'Help center',
    subtitle: 'Answers about buying, renting and permits, and our advisors',
    href: '/agents',
    keywords: 'advisor agent broker help center faq golden visa ejari rera permit trakheesi support'
  },
  {
    title: 'Saved Wishlist',
    subtitle: 'Compare your saved Dubai properties',
    href: '/wishlist',
    keywords: 'wishlist saved favorites heart compare'
  },
  {
    title: 'Dubai market insights',
    subtitle: 'Real prices, rents and yields per area',
    href: '/market',
    keywords: 'market prices rents yield index area insights report'
  },
  {
    title: 'News',
    subtitle: 'News and guides about buying, renting and living in Dubai.',
    href: '/news',
    keywords: 'news blog guide article'
  },
  {
    title: 'About HomeNet',
    subtitle: 'Dubai real estate platform by Arabic Diraco',
    href: '/about',
    keywords: 'about homenet company diraco dubai'
  },
  {
    title: 'Contact HomeNet',
    subtitle: 'Ask us about a home, a viewing, or placing your own home.',
    href: '/contact',
    keywords: 'contact email phone question desk'
  }
];

export const GET: RequestHandler = async ({ url }) => {
  const raw = (url.searchParams.get('q') || '').trim().slice(0, 120);
  const q = normalizeSearch(raw);
  const langParam = url.searchParams.get('lang');
  const lang: Lang = isLang(langParam) ? langParam : 'en';

  const [rawProps, rawAgents, rawNews] = await Promise.all([
    listProperties({ status: 'active' }),
    listAgents(),
    listNews()
  ]);

  const allProps = rawProps.map((p) => localizeProperty(p, lang));
  const allAgents = rawAgents.map((a) => localizeAgent(a, lang));
  const allNews = rawNews.map((n) => localizeNews(n, lang));

  const districtMap = new Map<string, number>();
  for (const p of allProps) {
    if (p.neighborhood) {
      districtMap.set(p.neighborhood, (districtMap.get(p.neighborhood) ?? 0) + 1);
    }
  }

  const wanted = understood({ ...ANYTHING, query: raw });
  const words = wanted.query.split(' ').filter(Boolean);

  const districts = [...districtMap.entries()]
    .filter(([name]) => !q || normalizeSearch(name).includes(q) || words.some((word) => normalizeSearch(name).includes(word)))
    .sort((a, b) => b[1] - a[1])
    .slice(0, q ? 4 : 5)
    .map(([name, count]) => ({
      name,
      count,
      href: `/?q=${encodeURIComponent(name)}`
    }));

  const matchedProps = q ? allProps.filter((p) => fits(wanted, p)).slice(0, 5) : allProps.filter((p) => p.featured).slice(0, 4);

  const properties = matchedProps.map((p) => ({
    id: p.id,
    title: p.title,
    subtitle: [p.neighborhood || p.city, p.bedrooms > 0 ? countOf(lang, 'bed', p.bedrooms) : translate(lang, p.category), p.areaSqft > 0 && translate(lang, '{sqft} sq ft', { sqft: p.areaSqft.toLocaleString('en-US') })].filter(Boolean).join(' · '),
    priceLabel: formatPrice(p, lang),
    purpose: p.purpose,
    image: p.images[0] || '/homenet/art/villa-palm.svg',
    href: `/properties/${p.slug}`
  }));

  const advisors = (!q
    ? []
    : allAgents.filter((a) => a.searchText.includes(q)).slice(0, 3)
  ).map((a) => ({
    id: a.id,
    name: a.name,
    role: a.role,
    avatarUrl: a.avatarUrl || '/icons/user.png',
    href: `/agents/${a.id}`
  }));

  const pages = (!q
    ? STATIC_PAGES.slice(0, 2)
    : STATIC_PAGES.filter((p) =>
        normalizeSearch(
          `${p.title} ${p.subtitle} ${p.keywords} ${translate('ar', p.title)} ${translate('ar', p.subtitle)}`
        ).includes(q)
      ).slice(0, 3)
  ).map(({ title, subtitle, href }) => ({
    title: translate(lang, title),
    subtitle: translate(lang, subtitle),
    href
  }));

  const news = (!q
    ? []
    : allNews.filter((n) => n.searchText.includes(q)).slice(0, 2)
  ).map((n) => ({
    id: n.id,
    title: n.title,
    category: n.category,
    href: `/news/${n.slug}`
  }));

  const payload: SmartSearchPayload = {
    query: raw,
    districts,
    properties,
    advisors,
    pages,
    news
  };

  return json(payload, { headers: { 'cache-control': 'no-store' } });
};
