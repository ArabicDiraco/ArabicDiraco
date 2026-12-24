import { CURRENCIES, amountText, convert, goldGram } from '$lib/markets/currencies';
import { isUpcoming } from '$lib/meetings/types';
import { stickers, stickerNames } from '$lib/stickers';
import { AREAS } from '$lib/server/dubaiMarket';
import { getRates } from '$lib/server/markets/currencies';
import { listMeetings } from '$lib/server/meetings/store';
import { getFeedNews } from '$lib/server/news/rss';
import { dayNumber, ofTheDay, picksOfToday } from '$lib/server/today';
import type { PageServerLoad } from './$types';

/** The newest story of each publisher, so that not one of them fills the list. */
function oneOfEach<T extends { sourceName?: string }>(stories: T[], max: number): T[] {
  const seen = new Set<string | undefined>();
  return stories.filter((s) => !seen.has(s.sourceName) && seen.add(s.sourceName)).slice(0, max);
}

export const load: PageServerLoad = async ({ locals }) => {
  const day = dayNumber();
  const [picks, news, rates, meetings, feed, trending] = await Promise.all([
    picksOfToday(locals.arabicdiraco, day),
    getFeedNews().catch(() => []),
    getRates().catch(() => null),
    listMeetings().catch(() => []),
    locals.arabicdiraco.getHomeFeed().catch(() => null),
    locals.arabicdiraco.getTrending().catch(() => [])
  ]);

  // The dollar hardly moves against the dirham, so it gets no day.
  const money = ofTheDay(CURRENCIES.filter((c) => c.code !== 'AED' && c.code !== 'USD' && rates?.perDollar[c.code]), day);
  const area = ofTheDay(AREAS, day);
  const name = ofTheDay([...stickerNames], day);
  const gram = rates && goldGram(24, 'AED', rates);

  return {
    picks,
    stories: oneOfEach(news, 6),
    gold: gram ? amountText(gram) : null,
    money: rates && money ? { name: money.name, code: money.code, amount: amountText(convert(100, 'AED', money.code, rates)) } : null,
    area: area ? { name: area.en, price: area.price, rent: area.rent } : null,
    meetings: meetings.filter((m) => isUpcoming(m)).slice(0, 4),
    sticker: name ? { name, label: stickers[name].label, ar: stickers[name].ar } : null,
    // What our own API knows about what people like.
    sections: (feed?.sections ?? []).filter((s) => s.items?.length),
    trending: (trending ?? []).slice(0, 6)
  };
};
