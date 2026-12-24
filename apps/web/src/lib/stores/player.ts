import { writable, get } from 'svelte/store';
import { browser } from '$app/environment';
import { getBrowserClient } from '$lib/api';
import { small } from '$lib/pictures';
import { keepListening, placeIn, stopListening } from '$lib/stores/listening';

export interface PlayableTrack {
  id: string;
  title: string;
  creator: string;
  artworkUrl?: string;
  /** Which colours the drawn cover has when there is no picture (see $lib/covers). */
  tone?: number;
  streamUrl: string;
  type: 'podcast' | 'audio' | 'radio';
  durationSeconds: number;
  episodeNumber?: number;
  podcastSlug?: string;
  contentId?: string;
  /** Its page on this website. */
  href?: string;
  /** For a part of an audiobook or album: how many seconds all parts take together. */
  whole?: number;
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface PlayerState {
  currentTrack: PlayableTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  buffered: number;
  isLoading: boolean;
  error: string | null;
  repeatMode: RepeatMode;
  isShuffled: boolean;
  queue: PlayableTrack[];
  queueIndex: number;
}

const initialState: PlayerState = {
  currentTrack: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 1.0,
  isMuted: false,
  playbackRate: 1.0,
  buffered: 0,
  isLoading: false,
  error: null,
  repeatMode: 'off',
  isShuffled: false,
  queue: [],
  queueIndex: -1
};

export const playerStore = writable<PlayerState>(initialState);

/** The one element that plays everything; it is in the player at the bottom of the page. */
let audioElement: HTMLAudioElement | null = null;
let lastHeartbeatTime = 0;
let lastKept = 0;
/** Where to go on, as soon as the sound is there. */
let startAt = 0;

const cannotPlay = (track: PlayableTrack | null) =>
  track?.type === 'radio' ? 'This station doesn’t play right now. Try again later.' : 'This doesn’t play right now. Try again later.';

/** Puts what is playing on the element and starts it. */
async function start(track: PlayableTrack): Promise<void> {
  if (!audioElement) return;
  audioElement.src = track.streamUrl;
  audioElement.playbackRate = track.type === 'radio' ? 1 : get(playerStore).playbackRate;
  try {
    await audioElement.play();
    playerStore.update((s) => ({ ...s, isPlaying: true, isLoading: false }));
    updateMediaSession(track);
  } catch (err) {
    // Another one was started before this one was there.
    if ((err as Error).name === 'AbortError') return;
    const asked = (err as Error).name === 'NotAllowedError';
    playerStore.update((s) => ({ ...s, isPlaying: false, isLoading: false, error: asked ? null : cannotPlay(track) }));
  }
}

/** Also when someone closes the page or puts the phone away: they come back where they were. */
export function keepPlace(): void {
  const { currentTrack } = get(playerStore);
  if (currentTrack && audioElement) keepListening(currentTrack, audioElement.currentTime, audioElement.duration);
}

export function registerAudioElement(el: HTMLAudioElement) {
  audioElement = el;

  if (browser) {
    // Restore persisted volume / speed preference
    const savedVol = localStorage.getItem('arabicdiraco_player_volume');
    if (savedVol) {
      const vol = parseFloat(savedVol);
      if (!isNaN(vol)) {
        audioElement.volume = vol;
        playerStore.update(s => ({ ...s, volume: vol }));
      }
    }

    const savedSpeed = localStorage.getItem('arabicdiraco_player_speed');
    if (savedSpeed) {
      const speed = parseFloat(savedSpeed);
      if (!isNaN(speed)) {
        audioElement.playbackRate = speed;
        playerStore.update(s => ({ ...s, playbackRate: speed }));
      }
    }
  }
}

// ==========================================
// PLAYBACK CONTROLLER
// ==========================================

export const playbackController = {
  async playTrack(track: PlayableTrack, newQueue?: PlayableTrack[]) {
    if (!browser) return;
    keepPlace();

    let queue = newQueue?.length ? [...newQueue] : get(playerStore).queue;
    let queueIndex = queue.findIndex((t) => t.id === track.id);
    if (queueIndex === -1) {
      queue = newQueue?.length ? [track, ...queue] : [...queue, track];
      queueIndex = newQueue?.length ? 0 : queue.length - 1;
    }

    startAt = track.type === 'radio' ? 0 : placeIn(track.id);
    playerStore.update((s) => ({
      ...s,
      currentTrack: track,
      queue,
      queueIndex,
      isLoading: true,
      error: null,
      currentTime: startAt,
      duration: track.durationSeconds || 0
    }));
    await start(track);
  },

  async togglePlay() {
    if (!audioElement) return;
    const { isPlaying, currentTrack, error } = get(playerStore);
    if (!currentTrack) return;

    if (isPlaying) {
      audioElement.pause();
      playerStore.update((s) => ({ ...s, isPlaying: false, isLoading: false }));
      if (currentTrack.type === 'radio') {
        // Nothing is fetched while it is silent, and it comes back live instead of minutes behind.
        audioElement.removeAttribute('src');
        audioElement.load();
        return;
      }
      keepPlace();
      syncHeartbeat(currentTrack, audioElement.currentTime, audioElement.duration);
      return;
    }

    if (currentTrack.type === 'radio' || error) {
      startAt = currentTrack.type === 'radio' ? 0 : placeIn(currentTrack.id);
      playerStore.update((s) => ({ ...s, isLoading: true, error: null }));
      return start(currentTrack);
    }
    try {
      await audioElement.play();
      playerStore.update((s) => ({ ...s, isPlaying: true, error: null }));
    } catch (err) {
      if ((err as Error).name !== 'AbortError') playerStore.update((s) => ({ ...s, isPlaying: false, error: cannotPlay(currentTrack) }));
    }
  },

  /** Stops and closes the player. */
  close() {
    keepPlace();
    if (audioElement) {
      audioElement.pause();
      audioElement.removeAttribute('src');
      audioElement.load();
    }
    playerStore.update((s) => ({ ...s, currentTrack: null, isPlaying: false, isLoading: false, error: null, currentTime: 0, duration: 0, queue: [], queueIndex: -1 }));
  },

  seek(seconds: number) {
    if (!audioElement || get(playerStore).currentTrack?.type === 'radio') return;
    if (!Number.isFinite(audioElement.duration)) {
      // Not there yet: it starts here once it is.
      startAt = Math.max(0, seconds);
      return;
    }
    const target = Math.max(0, Math.min(seconds, audioElement.duration));
    audioElement.currentTime = target;
    playerStore.update((s) => ({ ...s, currentTime: target }));
  },

  skip(seconds: number) {
    if (!audioElement) return;
    this.seek(audioElement.currentTime + seconds);
  },

  setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    if (audioElement) audioElement.volume = clamped;
    playerStore.update(s => ({ ...s, volume: clamped, isMuted: clamped === 0 }));
    if (browser) localStorage.setItem('arabicdiraco_player_volume', clamped.toString());
  },

  toggleMute() {
    if (!audioElement) return;
    const { isMuted, volume } = get(playerStore);
    if (isMuted) {
      audioElement.muted = false;
      playerStore.update(s => ({ ...s, isMuted: false }));
    } else {
      audioElement.muted = true;
      playerStore.update(s => ({ ...s, isMuted: true }));
    }
  },

  setPlaybackRate(rate: number) {
    if (audioElement) audioElement.playbackRate = rate;
    playerStore.update(s => ({ ...s, playbackRate: rate }));
    if (browser) localStorage.setItem('arabicdiraco_player_speed', rate.toString());
  },

  next() {
    const { queue, queueIndex, repeatMode, isShuffled } = get(playerStore);
    if (queue.length === 0) return;

    if (repeatMode === 'one' && audioElement) {
      audioElement.currentTime = 0;
      audioElement.play();
      return;
    }

    let nextIndex = queueIndex + 1;
    if (nextIndex >= queue.length) {
      if (repeatMode === 'all') {
        nextIndex = 0;
      } else {
        return;
      }
    }

    this.playTrack(queue[nextIndex]);
  },

  previous() {
    const { queue, queueIndex } = get(playerStore);
    if (queue.length === 0) return;

    if (audioElement && audioElement.currentTime > 3) {
      audioElement.currentTime = 0;
      playerStore.update(s => ({ ...s, currentTime: 0 }));
      return;
    }

    let prevIndex = queueIndex - 1;
    if (prevIndex < 0) {
      prevIndex = queue.length - 1;
    }

    this.playTrack(queue[prevIndex]);
  },

  toggleRepeat() {
    playerStore.update(s => {
      const nextMode: RepeatMode = s.repeatMode === 'off' ? 'all' : s.repeatMode === 'all' ? 'one' : 'off';
      return { ...s, repeatMode: nextMode };
    });
  },

  cycleRepeat() {
    this.toggleRepeat();
  },

  prev() {
    this.previous();
  },

  /** Mixes what comes after the one that plays. */
  toggleShuffle() {
    playerStore.update((s) => {
      if (s.isShuffled) return { ...s, isShuffled: false };
      const current = s.queue[s.queueIndex];
      const others = shuffleArray(s.queue.filter((_, i) => i !== s.queueIndex));
      return { ...s, isShuffled: true, queue: current ? [current, ...others] : others, queueIndex: current ? 0 : -1 };
    });
  },

  /** What plays after the one that plays now, once that is known. */
  setQueue(queue: PlayableTrack[]) {
    playerStore.update((s) => {
      const queueIndex = queue.findIndex((t) => t.id === s.currentTrack?.id);
      return queueIndex < 0 ? s : { ...s, queue: [...queue], queueIndex, isShuffled: false };
    });
  },

  addToQueue(track: PlayableTrack) {
    playerStore.update(s => ({ ...s, queue: [...s.queue, track] }));
  },

  removeFromQueue(index: number) {
    playerStore.update(s => {
      const newQueue = s.queue.filter((_, i) => i !== index);
      let newIdx = s.queueIndex;
      if (index < s.queueIndex) newIdx--;
      return { ...s, queue: newQueue, queueIndex: newIdx };
    });
  },

  clearQueue() {
    playerStore.update(s => ({ ...s, queue: s.currentTrack ? [s.currentTrack] : [], queueIndex: s.currentTrack ? 0 : -1 }));
  }
};

// ==========================================
// EVENT HANDLERS FOR AUDIO ELEMENT
// ==========================================

export function onTimeUpdate(e: Event) {
  const el = e.target as HTMLAudioElement;
  const { currentTrack } = get(playerStore);
  // An element without sound says 0; that is not where someone is.
  if (!currentTrack || startAt) return;
  const known = Number.isFinite(el.duration) && el.duration > 0;
  playerStore.update((s) => ({ ...s, currentTime: el.currentTime, duration: known ? el.duration : s.duration }));

  const now = Date.now();
  if (now - lastKept > 5_000) {
    lastKept = now;
    keepPlace();
  }
  // Tells our own API every ten seconds, when there is one.
  if (now - lastHeartbeatTime > 10_000) {
    lastHeartbeatTime = now;
    syncHeartbeat(currentTrack, el.currentTime, el.duration);
  }
}

export function onEnded() {
  const { currentTrack, queue, queueIndex, repeatMode } = get(playerStore);
  if (!currentTrack || !audioElement) return;
  if (currentTrack.type === 'radio') {
    playerStore.update((s) => ({ ...s, isPlaying: false, isLoading: false, error: 'The station stopped sending. Press play to try again.' }));
    return;
  }
  stopListening(currentTrack.id);
  syncHeartbeat(currentTrack, audioElement.duration, audioElement.duration, true);
  if (repeatMode === 'off' && queueIndex >= queue.length - 1) {
    playerStore.update((s) => ({ ...s, isPlaying: false }));
    return;
  }
  playbackController.next();
}

export function onLoadedMetadata(e: Event) {
  const el = e.target as HTMLAudioElement;
  if (startAt) {
    if (startAt < (Number.isFinite(el.duration) ? el.duration - 5 : Infinity)) el.currentTime = startAt;
    startAt = 0;
  }
  playerStore.update((s) => ({ ...s, duration: Number.isFinite(el.duration) ? el.duration : s.duration, isLoading: false }));
}

export function onProgress(e: Event) {
  const el = e.target as HTMLAudioElement;
  if (el.buffered.length > 0) {
    const end = el.buffered.end(el.buffered.length - 1);
    playerStore.update((s) => ({ ...s, buffered: Number.isFinite(el.duration) ? (end / (el.duration || 1)) * 100 : 0 }));
  }
}

/** The connection is too slow for a moment. */
export function onWaiting() {
  playerStore.update((s) => (s.isPlaying ? { ...s, isLoading: true } : s));
}

export function onPlaying() {
  playerStore.update((s) => ({ ...s, isPlaying: true, isLoading: false, error: null }));
}

/** Also when the phone does it: a call comes in, or the earphones go out. */
export function onPause(e: Event) {
  const el = e.target as HTMLAudioElement;
  if (el.ended || !el.hasAttribute('src')) return;
  keepPlace();
  playerStore.update((s) => (s.isLoading ? s : { ...s, isPlaying: false }));
}

export function onError(e: Event) {
  const el = e.target as HTMLAudioElement;
  if (!el.hasAttribute('src')) return;
  playerStore.update((s) => ({ ...s, isPlaying: false, isLoading: false, error: cannotPlay(s.currentTrack) }));
}

// ==========================================
// HELPERS & INTEGRATIONS
// ==========================================

/** What the phone shows on its lock screen, with the buttons that work there. */
function updateMediaSession(track: PlayableTrack) {
  if (!browser || !('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.creator,
    album: 'Arabic Diraco',
    artwork: track.artworkUrl ? [{ src: small(track.artworkUrl, 512), sizes: '512x512' }] : [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }]
  });

  const live = track.type === 'radio';
  const others = get(playerStore).queue.length > 1;
  const buttons: [MediaSessionAction, MediaSessionActionHandler | null][] = [
    ['play', () => playbackController.togglePlay()],
    ['pause', () => playbackController.togglePlay()],
    ['seekbackward', live ? null : (d) => playbackController.skip(-(d.seekOffset || 15))],
    ['seekforward', live ? null : (d) => playbackController.skip(d.seekOffset || 30)],
    ['seekto', live ? null : (d) => d.seekTime !== undefined && playbackController.seek(d.seekTime)],
    ['previoustrack', others ? () => playbackController.previous() : null],
    ['nexttrack', others ? () => playbackController.next() : null]
  ];
  for (const [name, handler] of buttons) {
    try {
      navigator.mediaSession.setActionHandler(name, handler);
    } catch {
      // This browser doesn't have that button.
    }
  }
}

async function syncHeartbeat(track: PlayableTrack, position: number, duration: number, isCompleted = false) {
  try {
    const client = await getBrowserClient();
    await client.sendPlaybackHeartbeat({
      mediaId: track.id,
      positionSeconds: Math.floor(position),
      durationSeconds: Math.floor(duration),
      isCompleted
    });
  } catch {
    // Non-blocking telemetry
  }
}

function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
