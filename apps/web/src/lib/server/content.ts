import {
  ArabicDiracoClient,
  type AudioFilterParams,
  type AudioTrack,
  type Book,
  type BookChapter,
  type Podcast,
  type PodcastEpisode,
  type PodcastFilterParams,
  type RadioStation,
  type SearchResult
} from '@arabicdiraco/sdk';
import { apiConfigured, apiOptions } from '$lib/server/api';
import { findFreeBooks, freeBook, freeChapters } from '$lib/server/books/free';
import { findRecordings, listedOnly, recording } from '$lib/server/listen/recordings';
import { episodesOf, findEpisode, findShows, searchEpisodes, showBySlug } from '$lib/server/listen/shows';
import { findStations, freeStation, freeStations } from '$lib/server/listen/stations';

/**
 * What the pages read: first what our own API has, then what everyone may read and hear. Every page, the search, the
 * sitemap and the app ask here, so nothing has to know where something comes from.
 */
export class SiteContent extends ArabicDiracoClient {
  // ---------- books ----------

  override async getBooks(params: { genre?: string; query?: string; page?: number; pageSize?: number } = {}): Promise<{ items: Book[]; totalCount: number }> {
    const { page = 1, pageSize = 18 } = params;
    return joined(await ours(() => super.getBooks(params), none), findFreeBooks(params), page, pageSize);
  }

  override async getBookBySlugOrId(identifier: string): Promise<Book> {
    return freeBook(identifier) ?? super.getBookBySlugOrId(identifier);
  }

  /** For the free books without the text, which is one page at a time: see `freeChapterText`. */
  override async getBookChapters(bookId: string): Promise<BookChapter[]> {
    return freeChapters(bookId) ?? super.getBookChapters(bookId);
  }

  // ---------- radio ----------

  override async getRadioStations(): Promise<RadioStation[]> {
    const [own, free] = await Promise.all([ours(() => super.getRadioStations(), [] as RadioStation[]), freeStations()]);
    return [...own, ...free];
  }

  override async getRadioStationBySlugOrId(identifier: string): Promise<RadioStation> {
    return (await freeStation(identifier)) ?? super.getRadioStationBySlugOrId(identifier);
  }

  // ---------- podcasts ----------

  override async getPodcasts(params: PodcastFilterParams = {}): Promise<{ items: Podcast[]; totalCount: number; page: number; pageSize: number }> {
    const { page = 1, pageSize = 18 } = params;
    const [own, free] = await Promise.all([ours<{ items: Podcast[]; totalCount: number }>(() => super.getPodcasts(params), none), findShows(params)]);
    return { ...joined<Podcast>(own, free, page, pageSize), page, pageSize };
  }

  override async getPodcastBySlugOrId(identifier: string): Promise<Podcast> {
    return (await showBySlug(identifier)) ?? super.getPodcastBySlugOrId(identifier);
  }

  override async getEpisodes(podcastId: string, page = 1, pageSize = 20): Promise<{ items: PodcastEpisode[]; totalCount: number }> {
    const free = await episodesOf(podcastId);
    if (!free) return super.getEpisodes(podcastId, page, pageSize);
    return joined<PodcastEpisode>(none, free, page, pageSize);
  }

  override async getPodcastEpisode(podcastIdentifier: string, episodeIdentifier: string): Promise<PodcastEpisode> {
    return (await findEpisode(podcastIdentifier, episodeIdentifier)) ?? super.getPodcastEpisode(podcastIdentifier, episodeIdentifier);
  }

  // ---------- recordings ----------

  override async getAudioTracks(params: AudioFilterParams = {}): Promise<{ items: AudioTrack[]; totalCount: number }> {
    const { page = 1, pageSize = 20 } = params;
    return joined<AudioTrack>(await ours(() => super.getAudioTracks(params), none), findRecordings(params).map(listedOnly), page, pageSize);
  }

  override async getAudioTrackById(id: string): Promise<AudioTrack> {
    return recording(id) ?? super.getAudioTrackById(id);
  }

  // ---------- search ----------

  override async search(query: string, type?: string, page = 1): Promise<SearchResult> {
    const [own, podcasts, episodes, radio] = await Promise.all([
      ours(() => super.search(query, type, page), null),
      findShows({ query }),
      searchEpisodes(query),
      findStations(query)
    ]);
    return {
      query,
      articles: own?.articles ?? [],
      podcasts: [...(own?.podcasts ?? []), ...podcasts],
      episodes: [...(own?.episodes ?? []), ...episodes],
      audio: [...(own?.audio ?? []), ...findRecordings({ query }).map(listedOnly)],
      books: [...(own?.books ?? []), ...findFreeBooks({ query })],
      creators: own?.creators ?? [],
      radio: [...(own?.radio ?? []), ...radio]
    };
  }
}

export const siteContent = (fetchImpl?: typeof fetch) => new SiteContent(apiOptions(fetchImpl));

const none = { items: [] as never[], totalCount: 0 };

/** What the API has, or `otherwise` without an API and when it doesn't answer. */
async function ours<T>(load: () => Promise<T>, otherwise: T): Promise<T> {
  return apiConfigured() ? load().catch(() => otherwise) : otherwise;
}

/** One page of two lists after each other: our own, which came as a page already, and then the free ones. */
export function joined<T>(own: { items: T[]; totalCount: number }, free: T[], page: number, pageSize: number): { items: T[]; totalCount: number } {
  const start = (page - 1) * pageSize;
  const from = Math.max(0, start - own.totalCount);
  const items = own.items.concat(free.slice(from, from + Math.max(0, pageSize - own.items.length)));
  return { items, totalCount: own.totalCount + free.length };
}
