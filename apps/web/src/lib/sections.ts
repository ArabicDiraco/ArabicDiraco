import type { StickerName } from '$lib/stickers';

/** The parts of Diraco, shown on the home page and in the directory at /overview. */
export interface SiteSection {
  name: string;
  ar: string;
  text: string;
  href: string;
  sticker: StickerName;
}

export const sectionGroups: { title: string; ar: string; items: SiteSection[] }[] = [
  {
    title: 'Read and listen',
    ar: 'اقرأ واستمع',
    items: [
      { name: 'News', ar: 'أخبار', text: 'World, business, technology, science and culture.', href: '/news', sticker: 'news' },
      { name: 'Podcasts', ar: 'بودكاست', text: 'Shows and episodes to follow.', href: '/podcasts', sticker: 'podcast' },
      { name: 'Live radio', ar: 'راديو', text: 'Stations you can play while you browse.', href: '/radio', sticker: 'radio' },
      { name: 'TV', ar: 'تلفزيون', text: 'Live and recorded video.', href: '/tv', sticker: 'tv' },
      { name: 'Books', ar: 'كتب', text: 'Read chapter by chapter, on any screen.', href: '/books', sticker: 'books' },
      { name: 'Audio', ar: 'صوتيات', text: 'Music and recordings.', href: '/audio', sticker: 'oud' }
    ]
  },
  {
    title: 'Money and home',
    ar: 'المال والبيت',
    items: [
      { name: 'Markets', ar: 'أسواق', text: 'Stock and crypto prices, with a practice account.', href: '/markets', sticker: 'markets' },
      { name: 'Currencies and gold', ar: 'العملات والذهب', text: 'What the dirham is worth, and gold per gram.', href: '/markets/currencies', sticker: 'wallet' },
      { name: 'Online Banking', ar: 'خدمات بنكية', text: 'Diraco Pay, the banking app we are building.', href: '/Banking', sticker: 'bank' },
      { name: 'HomeNet', ar: 'هوم نت', text: 'Homes to buy or rent in Dubai.', href: '/homenet', sticker: 'home' }
    ]
  },
  {
    title: 'People',
    ar: 'الناس',
    items: [
      { name: 'Meetings', ar: 'لقاءات', text: 'Talks and events in and around Dubai.', href: '/meetings', sticker: 'meetings' },
      { name: 'Creators', ar: 'صنّاع المحتوى', text: 'Who writes, hosts and records here.', href: '/creators', sticker: 'creators' },
      { name: 'Discover', ar: 'اكتشف', text: 'What others are reading and playing.', href: '/discover', sticker: 'discover' },
      { name: 'Help', ar: 'مساعدة', text: 'Answers to questions, and a way to write to us.', href: '/support', sticker: 'hello' }
    ]
  }
];

const all = sectionGroups.flatMap((g) => g.items);

/** The short row on the home page; the full list is one tap away. */
export const homeSections: SiteSection[] = ['/podcasts', '/radio', '/tv', '/books', '/markets', '/Banking', '/homenet', '/meetings'].map(
  (href) => all.find((s) => s.href === href)!
);
