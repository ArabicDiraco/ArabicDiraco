import type { PlayableTrack } from '$lib/stores/player';

/**
 * Where someone is in an episode or audiobook, so that it goes on from there next time. Only in this browser; Settings
 * shows it and can delete it.
 */
export interface Listening {
  track: PlayableTrack;
  /** Seconds. */
  at: number;
  of: number;
  when: number;
}

const KEY = 'arabicdiraco_listening';
const MAX = 40;
/** Shorter things simply start again. A short chapter of a long book is kept. */
const LONG = 5 * 60;

/** What was kept, without anything we can't play: other scripts and older versions can write there too. */
export function readListening(text: string | null): Listening[] {
  try {
    const list = JSON.parse(text ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.filter((kept: Listening | null) => {
      const { track, at, of } = kept ?? ({} as Partial<Listening>);
      return (
        !!track &&
        [track.id, track.title, track.creator, track.streamUrl].every((v) => typeof v === 'string' && v) &&
        /^(https:\/\/|\/(?!\/))/.test(track.streamUrl) &&
        /^\/(?!\/)/.test(track.href ?? '/') &&
        Number.isFinite(at) &&
        Number.isFinite(of) &&
        of! > 0
      );
    });
  } catch {
    return [];
  }
}

function read(): Listening[] {
  try {
    return readListening(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

function write(list: Listening[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage it starts at the beginning next time.
  }
}

/** Begun and not finished, the last one first. */
export const listeningNow = (type?: PlayableTrack['type']): Listening[] => read().filter((l) => !type || l.track.type === type);

export const placeIn = (id: string): number => read().find((l) => l.track.id === id)?.at ?? 0;

export function stopListening(id: string): void {
  write(read().filter((l) => l.track.id !== id));
}

export function keepListening(track: PlayableTrack, at: number, of: number): void {
  if (track.type === 'radio' || !Number.isFinite(of) || Math.max(of, track.whole ?? 0) < LONG) return;
  // Episodes end with names and music. After a chapter comes the next one, which is kept as soon as it plays.
  if (at > of - (track.whole ? 2 : 30)) return stopListening(track.id);
  if (at < 15 && !track.whole) return;
  // Of an audiobook only the chapter where someone is.
  const others = read().filter((l) => l.track.id !== track.id && !(track.whole && track.href && l.track.href === track.href));
  write([{ track, at: Math.floor(at), of: Math.round(of), when: Date.now() }, ...others]);
}
