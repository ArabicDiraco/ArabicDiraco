import type { AudioTrack, Podcast, PodcastEpisode, RadioStation } from '@arabicdiraco/sdk';
import { recordingTone } from '$lib/covers';
import type { PlayableTrack } from '$lib/stores/player';

/**
 * Things to hear, as the pages show them. What others make has a `website`: their own page, which we always link to.
 * The sound itself comes straight from them too.
 */
export interface SiteStation extends RadioStation {
  country?: string;
  language?: string;
  website?: string;
}

export interface SitePodcast extends Podcast {
  website?: string;
  /** The cover through our own address, which can be made small; `coverImageUrl` is the maker's. */
  picture?: string;
  /** Where a show of others can be heard in full; here are its newest episodes. */
  outside?: boolean;
}

export interface SiteEpisode extends PodcastEpisode {
  website?: string;
  /** Its own picture, when it has one. */
  picture?: string;
  showPicture?: string;
}

export interface AudioPart {
  title: string;
  seconds: number;
  url: string;
}

/** A recording: one track, or an audiobook or album in parts. */
export interface SiteAudio extends AudioTrack {
  parts?: AudioPart[];
  /** Who reads or plays it, when that isn't the writer or composer. */
  performer?: string;
  website?: string;
  /** The books on this website that are read aloud. */
  bookSlugs?: string[];
}

export const showAuthor = (p: SitePodcast) => p.authorName || p.creatorName || p.creator?.displayName || 'Arabic Diraco';

export const showCover = (p: SitePodcast) => p.picture ?? p.coverImageUrl;

export const episodeCover = (e: SiteEpisode, show: SitePodcast) => e.picture ?? (show.picture ? undefined : e.coverImageUrl) ?? showCover(show);

export const audioArtist = (t: SiteAudio) => t.artist || t.artistName || t.creator?.displayName || 'Arabic Diraco';

export const showHref = (p: Pick<Podcast, 'slug' | 'id'>) => `/podcasts/${encodeURIComponent(p.slug || p.id)}`;

export const episodeHref = (e: Pick<PodcastEpisode, 'slug' | 'id'>, show: Pick<Podcast, 'slug' | 'id'>) =>
  `${showHref(show)}/episodes/${encodeURIComponent(e.slug || e.id)}`;

/** The show of an episode that was found by itself. */
export const episodeShow = (e: SiteEpisode) =>
  ({ id: e.podcastId, slug: e.podcastSlug ?? '', title: e.podcastTitle ?? 'Podcast', picture: e.showPicture }) as SitePodcast;

export const stationHref = (s: Pick<RadioStation, 'slug' | 'id'>) => `/radio/${encodeURIComponent(s.slug || s.id)}`;

/** On a cover there is room for one name: of "Kalila wa Dimna · كليلة ودمنة" the Arabic one. */
export const coverTitle = (title: string) => title.split(' · ').at(-1) ?? title;

export const audioHref = (t: Pick<AudioTrack, 'slug' | 'id'>) => `/audio/${encodeURIComponent(t.slug || t.id)}`;

export function stationTrack(s: SiteStation): PlayableTrack {
  return {
    id: s.id,
    title: s.name,
    creator: s.nowPlayingTrack || s.currentProgram || s.genre || 'Radio',
    artworkUrl: s.logoUrl,
    streamUrl: s.streamUrl,
    type: 'radio',
    durationSeconds: 0,
    href: stationHref(s)
  };
}

export function episodeTrack(e: SiteEpisode, show: SitePodcast): PlayableTrack {
  const slug = show.slug || show.id;
  return {
    id: e.id,
    title: e.title,
    creator: show.title,
    artworkUrl: episodeCover(e, show),
    streamUrl: e.audioStreamUrl || e.audioUrl || `/api/v1/episodes/${e.id}/audio`,
    type: 'podcast',
    durationSeconds: e.durationSeconds || 0,
    episodeNumber: e.episodeNumber,
    podcastSlug: slug,
    href: episodeHref(e, show)
  };
}

/** What plays for a recording: itself, or its parts one after the other. */
export function audioTracks(t: SiteAudio): PlayableTrack[] {
  const whole: PlayableTrack = {
    id: t.id,
    title: t.title,
    creator: audioArtist(t),
    artworkUrl: t.coverImageUrl,
    tone: recordingTone(t.title),
    streamUrl: t.streamUrl || t.audioUrl || `/api/v1/audio/${t.id}/stream`,
    type: 'audio',
    durationSeconds: t.durationSeconds || 0,
    href: audioHref(t)
  };
  if (!t.parts?.length) return [whole];
  return t.parts.map((p, i) => ({
    ...whole,
    id: `${t.id}-${i + 1}`,
    title: p.title,
    creator: t.title,
    streamUrl: p.url,
    durationSeconds: p.seconds,
    whole: t.durationSeconds
  }));
}

/** "4 min", "1 hr 20 min". Empty when nobody knows. */
export function howLong(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds)) return '';
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes} min`;
  return minutes % 60 ? `${hours} hr ${minutes % 60} min` : `${hours} hr`;
}

/** "1 episode", "12 episodes". */
export const count = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;

const inDubai = (t: number, year: boolean) =>
  new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year && { year: 'numeric' as const }), timeZone: 'Asia/Dubai' });

export const day = (date: string | undefined): string => {
  const t = Date.parse(date ?? '');
  return Number.isFinite(t) ? inDubai(t, true) : '';
};

/** For lists: without the year when it is this year. */
export const shortDay = (date: string | undefined): string => {
  const t = Date.parse(date ?? '');
  if (!Number.isFinite(t)) return '';
  return inDubai(t, inDubai(t, true).slice(-4) !== inDubai(Date.now(), true).slice(-4));
};
