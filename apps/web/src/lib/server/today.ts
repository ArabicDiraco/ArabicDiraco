import { bookAuthor } from '$lib/books';
import { audioArtist, audioHref, showAuthor, showCover, showHref, stationHref, type SiteAudio, type SitePodcast, type SiteStation } from '$lib/listen';
import { recordingTone } from '$lib/covers';
import { channelHref, channels } from '$lib/tv';
import type { SiteContent } from './content';
import { freeBooks } from './books/free';
import { recordings } from './listen/recordings';

/** The day in Dubai: everything that is "for today" changes at midnight there. */
export const dayNumber = (now = Date.now()) => Math.floor((now + 4 * 3_600_000) / 86_400_000);

/** One thing from a list, the next day the next one, so that everything gets its turn. */
export const ofTheDay = <T>(list: T[], day = dayNumber()): T | undefined => (list.length ? list[day % list.length] : undefined);

/** Something to read, hear or watch today, as it stands on a shelf. */
export interface TodayPick {
  what: string;
  title: string;
  by: string;
  href: string;
  image?: string | null;
  tone?: number;
}

const HOME = 'United Arab Emirates';

export async function picksOfToday(client: SiteContent, day = dayNumber()): Promise<TodayPick[]> {
  const [shows, stations] = await Promise.all([
    client.getPodcasts({ page: 1, pageSize: 200 }).then((r) => r.items as SitePodcast[]).catch(() => []),
    client.getRadioStations().then((all) => all as SiteStation[]).catch(() => [])
  ]);
  const book = ofTheDay(freeBooks, day);
  // Not the same book twice on one day.
  const recording = ofTheDay<SiteAudio>(recordings.filter((r) => !book || !r.bookSlugs?.includes(book.slug)), day);
  const show = ofTheDay(shows, day);
  const near = stations.filter((s) => s.country === HOME);
  const station = ofTheDay(near.length ? near : stations, day);
  const channel = ofTheDay(channels, day);

  return [
    show && { what: 'Podcast', title: show.title, by: showAuthor(show), href: showHref(show), image: showCover(show) },
    book && { what: 'Book', title: book.title, by: bookAuthor(book), href: `/books/${book.slug}`, image: book.coverImageUrl },
    recording && {
      what: recording.bookSlugs || recording.genre?.startsWith('Audiobooks') ? 'Audiobook' : 'Music',
      title: recording.title,
      by: audioArtist(recording),
      href: audioHref(recording),
      image: recording.coverImageUrl,
      tone: recordingTone(recording.title)
    },
    station && { what: 'Radio', title: station.name, by: station.genre ?? '', href: stationHref(station), image: station.logoUrl },
    channel && { what: 'Live TV', title: channel.name, by: `In ${channel.language}`, href: channelHref(channel) }
  ].filter((p): p is Exclude<typeof p, undefined> => !!p);
}
