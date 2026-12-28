/**
 * The Diraco sticker pack. The drawings are made by `scripts/build-stickers.mjs`
 * and served from `static/stickers`, the group `made` by `apps/ios/stickers`; this file only holds their names.
 */
export type StickerGroup = 'messenger' | 'diraco' | 'life' | 'made';

export interface StickerInfo {
  /** Read out by screen readers and shown under the sticker. */
  label: string;
  ar: string;
  group: StickerGroup;
}

export const stickers = {
  hello: { label: 'Hello', ar: 'مرحبا', group: 'messenger' },
  yalla: { label: "Let's go", ar: 'يلا', group: 'messenger' },
  shukran: { label: 'Thank you', ar: 'شكراً', group: 'messenger' },
  sleepy: { label: 'Sleepy', ar: 'نعسان', group: 'messenger' },
  lost: { label: 'Lost', ar: 'ضايع', group: 'messenger' },
  like: { label: 'Thumbs up', ar: 'لايك', group: 'life' },
  tamam: { label: 'All good', ar: 'تمام', group: 'life' },
  mabrook: { label: 'Congratulations', ar: 'مبروك', group: 'life' },
  meetings: { label: 'Coffee pot', ar: 'دلّة', group: 'life' },
  oud: { label: 'Oud', ar: 'عود', group: 'life' },
  discover: { label: 'Dhow', ar: 'داو', group: 'life' },
  home: { label: 'Wind tower', ar: 'برجيل', group: 'life' },
  saved: { label: 'Date palm', ar: 'نخلة', group: 'life' },
  science: { label: 'Astrolabe', ar: 'أسطرلاب', group: 'life' },
  news: { label: 'Newspaper', ar: 'جريدة', group: 'diraco' },
  radio: { label: 'Radio', ar: 'راديو', group: 'diraco' },
  podcast: { label: 'Microphone', ar: 'ميكروفون', group: 'diraco' },
  tv: { label: 'Television', ar: 'تلفزيون', group: 'diraco' },
  books: { label: 'Books', ar: 'كتب', group: 'diraco' },
  creators: { label: 'Reed pen', ar: 'قلم', group: 'diraco' },
  markets: { label: 'Chart', ar: 'أسواق', group: 'diraco' },
  bank: { label: 'Bank cards', ar: 'بطاقات', group: 'diraco' },
  technology: { label: 'Phone', ar: 'هاتف', group: 'diraco' },
  search: { label: 'Magnifier', ar: 'عدسة', group: 'diraco' },
  unplugged: { label: 'Unplugged', ar: 'مقطوع', group: 'diraco' },
  wallet: { label: 'Wallet', ar: 'محفظة', group: 'diraco' },
  'made-with-diraco': { label: 'Made with Diraco', ar: 'صُنع مع درعكو', group: 'made' },
  'diraco-seal': { label: 'The Diraco seal', ar: 'ختم درعكو', group: 'made' },
  'diraco-pay-card': { label: 'Diraco Pay', ar: 'درعكو باي', group: 'made' },
  'to-the-moon': { label: 'To the moon', ar: 'إلى القمر', group: 'made' },
  'hodl-habibi': { label: 'Hold on, habibi', ar: 'اصبر يا حبيبي', group: 'made' },
  'my-keys-my-coins': { label: 'My keys, my coins', ar: 'مفاتيحي، عملاتي', group: 'made' },
  'slow-and-stable': { label: 'Slow and stable', ar: 'ببطء وثبات', group: 'made' },
  'swap': { label: 'Swap', ar: 'بدّل', group: 'made' },
  'the-souq-is-open': { label: 'The souq is open', ar: 'السوق مفتوح', group: 'made' },
  'buy-the-dip': { label: 'Buy the dip', ar: 'اشترِ وقت الهبوط', group: 'made' },
  'green-day': { label: 'Green day', ar: 'يوم أخضر', group: 'made' },
  'chai-and-charts': { label: 'Chai and charts', ar: 'شاي ومخططات', group: 'made' },
  'paid': { label: 'Paid', ar: 'مدفوع', group: 'made' },
  'yalla-pay-me': { label: 'Yalla, pay me', ar: 'يلا ادفع لي', group: 'made' },
  'tap-paid': { label: 'Tap. Paid.', ar: 'المس. تم الدفع.', group: 'made' },
  'salary-day': { label: 'Salary day', ar: 'يوم الراتب', group: 'made' },
  'safe-with-me': { label: 'Safe with me', ar: 'بأمان معي', group: 'made' },
  'good-news': { label: 'Good news', ar: 'أخبار سارّة', group: 'made' }
} as const satisfies Record<string, StickerInfo>;

export type StickerName = keyof typeof stickers;

export const stickerNames = Object.keys(stickers) as StickerName[];

export function stickerSrc(name: StickerName): string {
  return `/stickers/${name}.svg`;
}

/** The text a sticker travels as in a chat message, so no database change is needed. */
export function stickerMessage(name: StickerName): string {
  return `[sticker:${name}]`;
}

/** The sticker in a message that is nothing but a sticker, otherwise null. */
export function stickerIn(body: string): StickerName | null {
  const name = /^\[sticker:([a-z-]+)\]$/.exec(body.trim())?.[1];
  return name && Object.hasOwn(stickers, name) ? (name as StickerName) : null;
}

/** One-line version of a message for the chat list. */
export function messagePreview(body: string): string {
  const name = stickerIn(body);
  return name ? `Sticker: ${stickers[name].label}` : body;
}
