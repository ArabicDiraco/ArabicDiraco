import type { SiteStation } from '$lib/listen';
import { matches } from '$lib/search/types';
import { cachedForAll } from '$lib/server/markets/cache';
import list from './stations.json';

/**
 * Radio stations of others that send their programme over the internet for everyone. The list and the addresses are
 * ours. Radio Browser, an open list whose computers try every station a few times a day, says which ones are silent.
 */
interface Listed {
  /** The station's number at Radio Browser. */
  id: string;
  slug: string;
  name: string;
  /** Other names people look for. */
  also?: string;
  about: string;
  genre: string;
  country?: string;
  language?: string;
  website?: string;
  stream: string;
}

const listed = list as Listed[];
const SERVERS = ['https://de1.api.radio-browser.info', 'https://de2.api.radio-browser.info'];
const FRESH = 3 * 3_600_000;
const KEEP = 24 * 3_600_000;
const PAUSE = 10 * 60_000;

let restingUntil = 0;

/**
 * The stations that gave no sound at the last check. Everybody can change the addresses at Radio Browser, so we never
 * take one over, and a check of another address than ours says nothing about ours.
 */
export function silentOnes(checks: unknown, stations: Pick<Listed, 'id' | 'stream'>[] = listed): string[] {
  const ours = new Map(stations.map((s) => [s.id, s.stream]));
  return (Array.isArray(checks) ? checks : []).flatMap((check: { stationuuid?: unknown; url?: unknown; lastcheckok?: unknown }) =>
    typeof check?.stationuuid === 'string' && typeof check.url === 'string' && ours.get(check.stationuuid) === check.url && Number(check.lastcheckok) === 0
      ? [check.stationuuid]
      : []
  );
}

async function ask(): Promise<string[]> {
  let problem: unknown;
  for (const server of SERVERS) {
    try {
      const res = await fetch(`${server}/json/stations/byuuid?uuids=${listed.map((s) => s.id).join(',')}`, {
        headers: { accept: 'application/json', 'user-agent': 'RadioPage/1.0' },
        signal: AbortSignal.timeout(3_000)
      });
      if (!res.ok) throw new Error(String(res.status));
      return silentOnes(await res.json());
    } catch (err) {
      problem = err;
    }
  }
  throw problem;
}

async function silentNow(): Promise<Set<string>> {
  if (!listed.length || restingUntil > Date.now()) return new Set();
  try {
    return new Set(await cachedForAll('radio:silent', FRESH, ask, KEEP));
  } catch (err) {
    restingUntil = Date.now() + PAUSE;
    console.warn(`[radio] The stations could not be checked (${(err as Error).message})`);
    return new Set();
  }
}

const toStation = (s: Listed, isLive: boolean): SiteStation => ({
  id: s.id,
  name: s.name,
  slug: s.slug,
  description: s.about,
  streamUrl: s.stream,
  genre: s.genre,
  isLive,
  listenerCount: 0,
  country: s.country,
  language: s.language,
  website: s.website
});

/** The stations that are on air. Without an answer about them it is all of them. */
export async function freeStations(): Promise<SiteStation[]> {
  const silent = await silentNow();
  return listed.filter((s) => !silent.has(s.id)).map((s) => toStation(s, true));
}

const words = new Map(listed.map((s) => [s.id, `${s.name} ${s.also ?? ''} ${s.genre} ${s.country ?? ''} ${s.language ?? ''} ${s.about} radio إذاعة راديو`]));

export const findStations = async (query: string): Promise<SiteStation[]> => (await freeStations()).filter((s) => matches(query, words.get(s.id) ?? s.name));

/** Also when it is off the air for a moment: its page stays where it was. */
export async function freeStation(idOrSlug: string): Promise<SiteStation | undefined> {
  const s = listed.find((x) => x.slug === idOrSlug || x.id === idOrSlug);
  return s && toStation(s, !(await silentNow()).has(s.id));
}
