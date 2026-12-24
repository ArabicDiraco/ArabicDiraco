<script lang="ts">
  import { onMount } from 'svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import {
    playerStore,
    playbackController,
    registerAudioElement,
    keepPlace,
    onTimeUpdate,
    onEnded,
    onLoadedMetadata,
    onProgress,
    onWaiting,
    onPlaying,
    onPause,
    onError
  } from '$lib/stores/player';

  /** The bar at the bottom while something plays. It stays when someone goes to another page. */

  let sound: HTMLAudioElement;
  let listOpen = false;

  onMount(() => registerAudioElement(sound));

  $: track = $playerStore.currentTrack;
  $: live = track?.type === 'radio';
  $: length = $playerStore.duration || 0;
  $: done = length ? Math.min(100, ($playerStore.currentTime / length) * 100) : 0;
  $: if (!track || $playerStore.queue.length < 2) listOpen = false;

  const speeds = [0.75, 1, 1.25, 1.5, 1.75, 2];

  function clock(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = String(Math.floor(seconds % 60)).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
  }

  /** The list opens where someone is, also in a book of sixty chapters. */
  function show(row: HTMLElement, now: boolean) {
    const list = row.parentElement;
    if (now && list) list.scrollTop = row.offsetTop - list.offsetTop - row.offsetHeight;
  }

  const number = (e: Event) => Number((e.currentTarget as HTMLInputElement | HTMLSelectElement).value);
</script>

<svelte:window on:pagehide={keepPlace} />
<svelte:document on:visibilitychange={keepPlace} />

<audio
  bind:this={sound}
  on:timeupdate={onTimeUpdate}
  on:ended={onEnded}
  on:loadedmetadata={onLoadedMetadata}
  on:progress={onProgress}
  on:waiting={onWaiting}
  on:playing={onPlaying}
  on:pause={onPause}
  on:error={onError}
  preload="auto"
></audio>

{#if track}
  <aside class="player" aria-label="Player">
    {#if !live && length > 0}
      <input
        class="line"
        type="range"
        min="0"
        max={length}
        step="1"
        value={$playerStore.currentTime}
        style="--done: {done}%"
        aria-label="Where you are"
        aria-valuetext="{clock($playerStore.currentTime)} of {clock(length)}"
        on:input={(e) => playbackController.seek(number(e))}
      />
    {/if}

    <div class="bar">
      <svelte:element this={track.href ? 'a' : 'div'} class="what" href={track.href}>
        <span class="art"><CoverArt title={track.title} image={track.artworkUrl} tone={track.tone} showTitle={false} size={120} /></span>
        <span class="text">
          <strong dir="auto">{track.title}</strong>
          {#if $playerStore.error}
            <span class="problem" role="alert">{$playerStore.error}</span>
          {:else}
            <span>{#if live}<span class="live">Live</span>{/if}<bdi>{track.creator}</bdi></span>
          {/if}
        </span>
      </svelte:element>

      <div class="buttons">
        {#if !live}
          <button type="button" class="small skip" on:click={() => playbackController.skip(-15)} aria-label="Back 15 seconds">
            <svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v4.5h4.5" /><text x="12" y="15.4" text-anchor="middle">15</text></svg>
          </button>
        {/if}
        <button type="button" class="play" on:click={() => playbackController.togglePlay()} aria-label={$playerStore.isPlaying ? 'Pause' : 'Play'}>
          {#if $playerStore.isLoading}
            <span class="wait"></span>
          {:else if $playerStore.isPlaying}
            <svg viewBox="0 0 24 24" class="full"><rect x="6.5" y="5" width="3.8" height="14" rx="1" /><rect x="13.7" y="5" width="3.8" height="14" rx="1" /></svg>
          {:else}
            <svg viewBox="0 0 24 24" class="full"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
          {/if}
        </button>
        {#if !live}
          <button type="button" class="small" on:click={() => playbackController.skip(30)} aria-label="Forward 30 seconds">
            <svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v4.5h-4.5" /><text x="12" y="15.4" text-anchor="middle">30</text></svg>
          </button>
        {/if}
      </div>

      <div class="more">
        {#if !live}
          <span class="time">{clock($playerStore.currentTime)} / {clock(length)}</span>
          <select class="speed" aria-label="Speed" value={$playerStore.playbackRate} on:change={(e) => playbackController.setPlaybackRate(number(e))}>
            {#each speeds as speed}<option value={speed}>{speed}x</option>{/each}
          </select>
        {/if}
        <div class="volume">
          <button type="button" class="small" on:click={() => playbackController.toggleMute()} aria-label={$playerStore.isMuted ? 'Sound on' : 'Sound off'}>
            <svg viewBox="0 0 24 24">
              <path d="M11 5 6 9H3v6h3l5 4z" />
              {#if $playerStore.isMuted || !$playerStore.volume}<path d="m22 9-6 6M16 9l6 6" />{:else}<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />{/if}
            </svg>
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={$playerStore.isMuted ? 0 : $playerStore.volume}
            style="--done: {($playerStore.isMuted ? 0 : $playerStore.volume) * 100}%"
            aria-label="Volume"
            on:input={(e) => playbackController.setVolume(number(e))}
          />
        </div>
        {#if $playerStore.queue.length > 1}
          <button type="button" class="small" class:on={listOpen} on:click={() => (listOpen = !listOpen)} aria-expanded={listOpen} aria-label="What plays next">
            <svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></svg>
          </button>
        {/if}
      </div>

      <button type="button" class="small" on:click={() => playbackController.close()} aria-label="Stop and close the player">
        <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>

    {#if listOpen}
      <div class="list">
        <div class="list-head">
          <h2>What plays next</h2>
          <button type="button" class="ad-chip" class:active={$playerStore.isShuffled} aria-pressed={$playerStore.isShuffled} on:click={() => playbackController.toggleShuffle()}>Shuffle</button>
          <button type="button" class="ad-chip" class:active={$playerStore.repeatMode !== 'off'} on:click={() => playbackController.toggleRepeat()}>
            {$playerStore.repeatMode === 'one' ? 'Repeat this one' : $playerStore.repeatMode === 'all' ? 'Repeat all' : 'Repeat'}
          </button>
        </div>
        <ul>
          {#each $playerStore.queue as item, i (item.id)}
            <li class:now={i === $playerStore.queueIndex} use:show={i === $playerStore.queueIndex}>
              <button type="button" class="item" on:click={() => playbackController.playTrack(item)} aria-current={i === $playerStore.queueIndex ? 'true' : undefined}>
                <strong dir="auto">{item.title}</strong>
                <span dir="auto">{item.creator}</span>
              </button>
              {#if i !== $playerStore.queueIndex}
                <button type="button" class="small" on:click={() => playbackController.removeFromQueue(i)} aria-label="Take {item.title} off the list">
                  <svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17" /></svg>
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </aside>
{/if}

<style>
  .player {
    position: fixed;
    inset: auto 0 0;
    /* Above the floating bar (96), for the list that opens over it. */
    z-index: 97;
    height: calc(var(--player-height) + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: #ffffff;
    box-shadow: 0 0 0 1px var(--ad-line), 0 -8px 24px rgba(16, 18, 24, 0.06);
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 1rem;
    height: 100%;
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0 var(--gutter);
  }

  .what {
    flex: 1 1 0;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 0;
    color: inherit;
    text-decoration: none;
  }

  .art {
    flex: 0 0 3rem;
  }

  .art :global(.cover) {
    border-radius: var(--radius-sm);
  }

  .text {
    display: grid;
    min-width: 0;
    line-height: 1.35;
  }

  .text strong,
  .text > span {
    overflow: hidden;
    text-align: left;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .text strong {
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  a.what:hover strong {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .text > span {
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .text > .problem {
    white-space: normal;
    color: var(--ad-error);
  }

  .live {
    margin-right: 0.375rem;
    font-weight: 700;
    color: var(--ad-error);
  }

  .buttons,
  .more,
  .volume {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .more {
    flex: 1 1 0;
    justify-content: flex-end;
  }

  button {
    color: var(--ad-ink);
  }

  .play {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 50%;
    background: var(--ad-ink);
    color: #ffffff;
  }

  .play:hover {
    background: #2a2e35;
  }

  .small {
    flex: none;
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 50%;
  }

  .small:hover,
  .small.on {
    background: var(--ad-fill);
  }

  svg {
    width: 1.375rem;
    height: 1.375rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  svg.full {
    fill: currentColor;
    stroke: none;
  }

  svg text {
    fill: currentColor;
    stroke: none;
    font-size: 7.5px;
    font-weight: 700;
  }

  .wait {
    width: 1.125rem;
    height: 1.125rem;
    border: 2px solid rgba(255, 255, 255, 0.35);
    border-top-color: #ffffff;
    border-radius: 50%;
    animation: turn 0.7s linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }

  .time {
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    color: var(--ad-muted);
  }

  .speed {
    height: 2.25rem;
    padding: 0 0.625rem;
    border: 0;
    border-radius: var(--radius-md);
    background: var(--ad-fill);
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  /* ---------- lines to drag ---------- */
  input[type='range'] {
    appearance: none;
    -webkit-appearance: none;
    height: 1rem;
    margin: 0;
    background: linear-gradient(var(--ad-ink), var(--ad-ink)) 0 50% / var(--done) 4px no-repeat, linear-gradient(var(--ad-line), var(--ad-line)) 0 50% / 100% 4px no-repeat;
    cursor: pointer;
  }

  input[type='range']::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 0.75rem;
    height: 0.75rem;
    border-radius: 50%;
    background: var(--ad-ink);
  }

  input[type='range']::-moz-range-thumb {
    width: 0.75rem;
    height: 0.75rem;
    border: 0;
    border-radius: 50%;
    background: var(--ad-ink);
  }

  .line {
    position: absolute;
    top: -0.5rem;
    left: 0;
    width: 100%;
  }

  .volume input {
    width: 5rem;
  }

  /* ---------- what plays next ---------- */
  .list {
    position: absolute;
    right: max(var(--gutter), calc((100vw - var(--container-max)) / 2 + var(--gutter)));
    bottom: calc(100% + 0.75rem);
    display: flex;
    flex-direction: column;
    width: 23rem;
    max-height: min(26rem, 60vh);
    border-radius: var(--radius-lg);
    background: #ffffff;
    box-shadow: 0 0 0 1px var(--ad-card-line), var(--shadow-lg);
  }

  .list-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.875rem 1rem;
  }

  .list-head h2 {
    flex: 1;
    margin: 0;
    font-size: 1rem;
  }

  .list ul {
    margin: 0;
    padding: 0 0.5rem 0.5rem;
    overflow-y: auto;
    list-style: none;
  }

  .list li {
    display: flex;
    align-items: center;
    border-radius: var(--radius-md);
  }

  .list li:hover,
  .list li.now {
    background: var(--ad-band);
  }

  .item {
    flex: 1;
    display: grid;
    min-width: 0;
    padding: 0.5rem;
    text-align: left;
  }

  .item > * {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .item strong {
    font-size: 0.875rem;
    font-weight: 600;
  }

  .item span {
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  @media (max-width: 1000px) {
    .volume {
      display: none;
    }
  }

  @media (max-width: 760px) {
    .more,
    .skip {
      display: none;
    }

    .bar {
      gap: 0.5rem;
      padding-right: 0.75rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .wait {
      animation-duration: 2s;
    }
  }
</style>
